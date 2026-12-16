import { computed, onScopeDispose, ref } from "vue";
import { toast } from "vue-sonner";
import type { Ref } from "vue";
import type { useI18n } from "vue-i18n";
import type { AcceptableValue } from "reka-ui";
import type { ProfileTheme } from "vrchat";
import type { useAuthStore } from "@/stores/auth";
import type { useModalStore } from "@/stores/modal";
import type { EditProfileDialogState } from "@/stores/user-state";
import type { Json } from "@/types/vrcx";
import { userRequest } from "../../../../api/user";
import { getThemeHexColor, normalizeColor } from "../edit-profile-colors";

type Translate = ReturnType<typeof useI18n>["t"];
type ModalStore = ReturnType<typeof useModalStore>;
type AuthStore = ReturnType<typeof useAuthStore>;

type EditProfileThemeDeps = {
  t: Translate;
  modalStore: Pick<ModalStore, "prompt">;
  authStore: Pick<AuthStore, "cachedConfig">;
};

function isProfileTheme(value: unknown): value is Json<ProfileTheme> {
  if (typeof value !== "object" || value === null) return false;
  return (
    "id" in value &&
    typeof value.id === "string" &&
    "name" in value &&
    typeof value.name === "string" &&
    "buttonColor" in value &&
    typeof value.buttonColor === "string" &&
    "iconColor" in value &&
    typeof value.iconColor === "string" &&
    "subtextColor" in value &&
    typeof value.subtextColor === "string"
  );
}

export function useEditProfileTheme(editProfileDialog: Ref<EditProfileDialogState>, { t, modalStore, authStore }: EditProfileThemeDeps) {
  const themeButtonColorValue = computed(() => getThemeHexColor(editProfileDialog.value.themeButtonColor));
  const themeIconColorValue = computed(() => getThemeHexColor(editProfileDialog.value.themeIconColor));
  const themeSubtextColorValue = computed(() => getThemeHexColor(editProfileDialog.value.themeSubtextColor));

  const dialog = editProfileDialog.value;
  const pending = new Map<string, Parameters<typeof userRequest.saveProfileTheme>[0]>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let saving: Promise<void> | undefined;
  let isDisposed = false;
  const isDeleting = ref(false);
  const active = () => !isDisposed && dialog.visible && editProfileDialog.value === dialog;

  onScopeDispose(() => {
    isDisposed = true;
    clearTimeout(timer);
    pending.clear();
  });

  function reportFailure() {
    if (active()) toast.error(t("dialog.edit_profile.theme_save_failed"));
  }

  function applyTheme(theme: Json<ProfileTheme> | undefined) {
    dialog.themeId = theme?.id ?? "";
    dialog.themeName = theme?.name ?? "";
    dialog.themeButtonColor = normalizeColor(theme?.buttonColor);
    dialog.themeIconColor = normalizeColor(theme?.iconColor);
    dialog.themeSubtextColor = normalizeColor(theme?.subtextColor);
  }

  function handleThemeChange(value: AcceptableValue) {
    const selected = dialog.themes.find((theme) => theme.id === value);
    if (selected) applyTheme(selected);
  }

  function handleThemeButtonColorInput(event: string) {
    dialog.themeButtonColor = normalizeColor(event);
    handleThemeInput();
  }

  function handleThemeIconColorInput(event: string) {
    dialog.themeIconColor = normalizeColor(event);
    handleThemeInput();
  }

  function handleThemeSubtextColorInput(event: string) {
    dialog.themeSubtextColor = normalizeColor(event);
    handleThemeInput();
  }

  function handleThemeInput() {
    if (!active() || dialog.loading || !dialog.themeId) return;
    const fields = {
      name: dialog.themeName,
      buttonColor: dialog.themeButtonColor,
      iconColor: dialog.themeIconColor,
      subtextColor: dialog.themeSubtextColor,
    };
    const theme = dialog.themes.find((item) => item.id === dialog.themeId);
    if (theme) Object.assign(theme, fields);
    else dialog.themes.push({ id: dialog.themeId, ...fields });
    pending.set(dialog.themeId, { themeId: dialog.themeId, ...fields });
    clearTimeout(timer);
    timer = setTimeout(() => void flushThemeChanges().catch(reportFailure), 300);
  }

  async function flushThemeChanges(): Promise<void> {
    clearTimeout(timer);
    while (saving) await saving;
    if (!active() || !pending.size) return;
    saving = savePending().finally(() => {
      saving = undefined;
    });
    await saving;
  }

  async function savePending() {
    for (const update of [...pending.values()]) {
      if (!active() || pending.get(update.themeId) !== update) continue;
      await userRequest.saveProfileTheme(update);
      if (pending.get(update.themeId) === update) pending.delete(update.themeId);
    }
  }

  async function deleteTheme() {
    const id = dialog.themeId;
    if (!active() || dialog.loading || !id) return;
    dialog.loading = true;
    isDeleting.value = true;
    const draft = pending.get(id);
    pending.delete(id);
    try {
      if (saving) await saving;
      if (!active()) return;
      await userRequest.deleteProfileTheme({ id });
      if (!active()) return;
      const index = dialog.themes.findIndex((theme) => theme.id === id);
      if (index !== -1) dialog.themes.splice(index, 1);
      if (dialog.themeId === id) applyTheme(dialog.themes.at(-1));
    } catch {
      if (draft && active()) pending.set(id, draft);
      reportFailure();
    } finally {
      isDeleting.value = false;
      dialog.loading = false;
    }
  }

  async function handleCreateNewTheme() {
    if (!active() || dialog.loading) return;
    dialog.loading = true;
    try {
      const { ok, value } = await modalStore.prompt({
        title: t("dialog.edit_profile.profile_theme"),
        description: t("dialog.edit_profile.theme_name_prompt"),
        confirmText: t("dialog.edit_profile.create_theme"),
        cancelText: t("dialog.alertdialog.cancel"),
        pattern: /^.{1,12}$/,
        errorMessage: t("dialog.edit_profile.theme_name_prompt"),
      });
      if (!ok || !active()) return;
      const defaults = authStore.cachedConfig.profileDefaults;
      const { json } = await userRequest.createProfileTheme({
        name: value,
        buttonColor: defaults?.themeButtonColor ?? "064b5c",
        iconColor: defaults?.themeIconColor ?? "6ae3f9",
        subtextColor: defaults?.themeSubtextColor ?? "a9a9a9",
      });
      if (!active()) return;
      if (!isProfileTheme(json) || !json.id) {
        reportFailure();
        return;
      }
      const existing = dialog.themes.find((theme) => theme.id === json.id);
      if (existing) Object.assign(existing, json);
      else dialog.themes.push(json);
      applyTheme(json);
    } catch {
      reportFailure();
    } finally {
      dialog.loading = false;
    }
  }

  return {
    isDeleting,
    flushThemeChanges,
    themeButtonColorValue,
    themeIconColorValue,
    themeSubtextColorValue,
    handleThemeChange,
    handleThemeButtonColorInput,
    handleThemeIconColorInput,
    handleThemeSubtextColorInput,
    handleThemeInput,
    handleCreateNewTheme,
    deleteTheme,
  };
}
