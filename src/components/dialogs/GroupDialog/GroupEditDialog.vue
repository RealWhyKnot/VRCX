<template>
  <Dialog :open="groupEditDialog.visible" @update:open="handleOpenChange">
    <DialogContent class="x-dialog sm:max-w-180 max-h-[85vh] overflow-hidden p-0 gap-0 flex flex-col">
      <DialogHeader class="px-6 pt-6 pb-4">
        <DialogTitle>
          {{ isEditMode ? t("dialog.group_edit.edit_header") : t("dialog.group_edit.create_header") }}
        </DialogTitle>
      </DialogHeader>

      <div class="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-6 py-2">
        <FieldGroup class="gap-4">
          <Field>
            <FieldLabel>{{ t("dialog.group_edit.name") }}</FieldLabel>
            <FieldContent>
              <InputGroupField v-model="nameText" size="sm" :maxlength="64" :disabled="groupEditDialog.loading" show-count />
            </FieldContent>
          </Field>

          <Field>
            <FieldLabel>{{ t("dialog.group_edit.short_code") }}</FieldLabel>
            <FieldContent>
              <InputGroupField
                :model-value="groupEditDialog.shortCode ?? ''"
                size="sm"
                :maxlength="6"
                :disabled="groupEditDialog.loading"
                show-count
                @update:model-value="updateShortCode"
              />
            </FieldContent>
          </Field>

          <Field>
            <FieldLabel>{{ t("dialog.group_edit.description") }}</FieldLabel>
            <FieldContent>
              <InputGroupTextareaField v-model="descriptionText" :rows="4" :maxlength="250" :disabled="groupEditDialog.loading" show-count />
            </FieldContent>
          </Field>

          <Field>
            <FieldLabel>{{ t("dialog.group_edit.join_state") }}</FieldLabel>
            <FieldContent>
              <Select v-model="groupEditDialog.joinState" :disabled="groupEditDialog.loading">
                <SelectTrigger size="sm" class="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem v-for="option in joinStateOptions" :key="option.value" :value="option.value">
                      {{ option.label }}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </FieldContent>
          </Field>

          <template v-if="!isEditMode">
            <Field>
              <FieldLabel>{{ t("dialog.group_edit.privacy") }}</FieldLabel>
              <FieldContent>
                <Select v-model="groupEditDialog.privacy" :disabled="groupEditDialog.loading">
                  <SelectTrigger size="sm" class="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="default">
                        {{ t("dialog.group.tags.public") }}
                      </SelectItem>
                      <SelectItem value="private">
                        {{ t("dialog.group.tags.private") }}
                      </SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </FieldContent>
            </Field>

            <Field>
              <FieldLabel>{{ t("dialog.group_edit.role_template") }}</FieldLabel>
              <FieldContent>
                <Select v-model="groupEditDialog.roleTemplate" :disabled="groupEditDialog.loading || groupEditDialog.roleTemplatesLoading">
                  <SelectTrigger size="sm" class="w-full">
                    <SelectValue
                      :placeholder="groupEditDialog.roleTemplatesLoading ? t('dialog.group_edit.loading_role_templates') : t('dialog.group_edit.role_template')"
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem v-for="template in roleTemplateOptions" :key="template.value" :value="template.value">
                        {{ template.label }}
                      </SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </FieldContent>
            </Field>
          </template>

          <template v-else>
            <Field>
              <FieldLabel>{{ t("dialog.group_edit.language") }}</FieldLabel>
              <FieldContent>
                <Select multiple :model-value="groupEditDialog.languages" :disabled="groupEditDialog.loading" @update:model-value="handleLanguagesChange">
                  <SelectTrigger size="sm" class="w-full">
                    <SelectValue>
                      <span class="truncate">
                        {{ selectedLanguageSummary || t("dialog.group_edit.no_language") }}
                      </span>
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem v-for="language in languageOptions" :key="language.value" :value="language.value">
                        {{ language.label }}
                      </SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </FieldContent>
            </Field>

            <Field>
              <FieldLabel>{{ t("dialog.group_edit.rules") }}</FieldLabel>
              <FieldContent>
                <InputGroupTextareaField v-model="rulesText" :rows="4" :maxlength="2048" :disabled="groupEditDialog.loading" show-count />
              </FieldContent>
            </Field>

            <Field>
              <FieldLabel>{{ t("dialog.group_edit.links") }}</FieldLabel>
              <FieldContent class="space-y-2">
                <InputGroupAction
                  v-for="(link, index) in groupEditDialog.links"
                  :key="index"
                  :model-value="link"
                  :maxlength="1000"
                  size="sm"
                  :disabled="groupEditDialog.loading"
                  @update:model-value="updateLink(index, $event)"
                >
                  <template #leading>
                    <img v-if="link" :src="getFaviconUrl(link)" class="w-[16px] h-[16px] align-middle" />
                    <div v-else class="w-[16px] h-[16px]" />
                  </template>
                  <template #actions>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      :disabled="groupEditDialog.loading"
                      :aria-label="t('common.actions.delete')"
                      @click="groupEditDialog.links.splice(index, 1)"
                    >
                      <Trash2 class="size-4" />
                    </Button>
                  </template>
                </InputGroupAction>
                <Button
                  variant="outline"
                  size="sm"
                  :disabled="groupEditDialog.loading || groupEditDialog.links.length >= maxLinks"
                  @click="groupEditDialog.links.push('')"
                >
                  {{ t("dialog.group_edit.add_link") }}
                </Button>
              </FieldContent>
            </Field>

            <Field>
              <FieldLabel class="sr-only">{{ t("dialog.group_edit.allow_join_prompt") }}</FieldLabel>
              <FieldContent>
                <label class="inline-flex items-start gap-2">
                  <Checkbox v-model="groupEditDialog.allowGroupJoinPrompt" :disabled="groupEditDialog.loading || groupEditDialog.joinState !== 'open'" />
                  <span class="space-y-1">
                    <span class="block">{{ t("dialog.group_edit.allow_join_prompt") }}</span>
                    <span class="block text-xs text-muted-foreground">
                      {{ t("dialog.group_edit.allow_join_prompt_description") }}
                    </span>
                  </span>
                </label>
              </FieldContent>
            </Field>
          </template>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel>{{ t("dialog.group_edit.banner") }}</FieldLabel>
              <FieldContent class="space-y-2">
                <img
                  v-if="groupEditDialog.bannerUrl"
                  :src="groupEditDialog.bannerUrl"
                  :alt="t('dialog.group_edit.banner')"
                  class="h-24 w-full rounded-md object-cover aspect-17/6"
                />
                <div class="flex gap-2">
                  <Button variant="outline" size="sm" :disabled="groupEditDialog.loading" @click="showGallerySelectDialog('banner')">
                    {{ t("dialog.group_edit.select_image") }}
                  </Button>
                  <Button v-if="groupEditDialog.bannerUrl" variant="outline" size="sm" :disabled="groupEditDialog.loading" @click="clearImage('banner')">
                    {{ t("dialog.group_edit.clear_image") }}
                  </Button>
                </div>
              </FieldContent>
            </Field>
            <Field>
              <FieldLabel>{{ t("dialog.group_edit.icon") }}</FieldLabel>
              <FieldContent class="space-y-2">
                <img
                  v-if="groupEditDialog.iconUrl"
                  :src="groupEditDialog.iconUrl"
                  :alt="t('dialog.group_edit.icon')"
                  class="h-24 w-24 rounded-md object-cover aspect-square"
                />
                <div class="flex gap-2">
                  <Button variant="outline" size="sm" :disabled="groupEditDialog.loading" @click="showGallerySelectDialog('icon')">
                    {{ t("dialog.group_edit.select_image") }}
                  </Button>
                  <Button v-if="groupEditDialog.iconUrl" variant="outline" size="sm" :disabled="groupEditDialog.loading" @click="clearImage('icon')">
                    {{ t("dialog.group_edit.clear_image") }}
                  </Button>
                </div>
              </FieldContent>
            </Field>
          </div>
        </FieldGroup>
      </div>

      <DialogFooter class="px-6 py-4">
        <Button variant="secondary" :disabled="groupEditDialog.loading" @click="closeDialog">
          {{ t("common.actions.cancel") }}
        </Button>
        <Button :disabled="!canSubmit" @click="saveGroup">
          {{ groupEditDialog.loading ? t("dialog.group_edit.saving") : isEditMode ? t("dialog.group_edit.save") : t("dialog.group_edit.create") }}
        </Button>
      </DialogFooter>

      <GallerySelectDialog :gallery-select-dialog="gallerySelectDialog" @select-image="handleGalleryImageSelect" />
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { storeToRefs } from "pinia";
import { Trash2 } from "lucide-vue-next";
import { toast } from "vue-sonner";
import { useI18n } from "vue-i18n";
import type { AcceptableValue } from "reka-ui";

import Button from "@/components/ui/button/Button.vue";
import Checkbox from "@/components/ui/checkbox/Checkbox.vue";
import Dialog from "@/components/ui/dialog/Dialog.vue";
import DialogContent from "@/components/ui/dialog/DialogContent.vue";
import DialogFooter from "@/components/ui/dialog/DialogFooter.vue";
import DialogHeader from "@/components/ui/dialog/DialogHeader.vue";
import DialogTitle from "@/components/ui/dialog/DialogTitle.vue";
import Field from "@/components/ui/field/Field.vue";
import FieldContent from "@/components/ui/field/FieldContent.vue";
import FieldGroup from "@/components/ui/field/FieldGroup.vue";
import FieldLabel from "@/components/ui/field/FieldLabel.vue";
import InputGroupAction from "@/components/ui/input-group/InputGroupAction.vue";
import InputGroupField from "@/components/ui/input-group/InputGroupField.vue";
import InputGroupTextareaField from "@/components/ui/input-group/InputGroupTextareaField.vue";
import Select from "@/components/ui/select/Select.vue";
import SelectContent from "@/components/ui/select/SelectContent.vue";
import SelectGroup from "@/components/ui/select/SelectGroup.vue";
import SelectItem from "@/components/ui/select/SelectItem.vue";
import SelectTrigger from "@/components/ui/select/SelectTrigger.vue";
import SelectValue from "@/components/ui/select/SelectValue.vue";

import { groupRequest } from "../../../api/group";
import { applyGroup } from "../../../coordinators/group-coordinator";
import { showGroupDialog } from "../../../coordinators/group-dialog-coordinator";
import { getFaviconUrl } from "../../../shared/utils/url-utils";
import { useAuthStore } from "../../../stores/auth";
import { useGroupStore } from "../../../stores/group";
import { useUserStore } from "../../../stores/user";
import GallerySelectDialog from "./GallerySelectDialog.vue";
import type { GallerySelectDialogState, GallerySelectionPayload } from "./group-dialog-types";

const { t } = useI18n();
const { groupEditDialog } = storeToRefs(useGroupStore());
const { subsetOfLanguages } = storeToRefs(useUserStore());
const { cachedConfig } = storeToRefs(useAuthStore());

const maxLinks = computed(() => cachedConfig.value.constants?.GROUPS?.MAX_LINKS ?? 3);
const maxLanguages = computed(() => cachedConfig.value.constants?.GROUPS?.MAX_LANGUAGES ?? 3);

type GalleryTarget = "banner" | "icon";

let galleryTarget: GalleryTarget = "banner";
const gallerySelectDialog = ref<GallerySelectDialogState>({
  visible: false,
  selectedFileId: "",
  selectedImageUrl: "",
  isIconGallerySelectDialog: false,
});

const isEditMode = computed(() => groupEditDialog.value.mode === "edit");
const canSubmit = computed(() => {
  const D = groupEditDialog.value;
  return (
    !D.loading &&
    !D.roleTemplatesLoading &&
    (D.name ?? "").trim().length >= 3 &&
    /^[A-Z0-9]{3,6}$/.test(D.shortCode ?? "") &&
    isJoinState(D.joinState) &&
    (isEditMode.value || (isPrivacy(D.privacy) && isRoleTemplate(D.roleTemplate)))
  );
});

const joinStateOptions = computed(() =>
  ["open", "request", "invite", "closed"].map((value) => ({
    value,
    label: t(`dialog.group.tags.${value}`),
  }))
);

const nameText = computed({
  get: () => groupEditDialog.value.name ?? "",
  set: (value: string) => {
    groupEditDialog.value.name = value;
  },
});
const descriptionText = computed({
  get: () => groupEditDialog.value.description ?? "",
  set: (value: string) => {
    groupEditDialog.value.description = value;
  },
});
const rulesText = computed({
  get: () => groupEditDialog.value.rules ?? "",
  set: (value: string) => {
    groupEditDialog.value.rules = value;
  },
});

const roleTemplateOptions = computed(() =>
  groupEditDialog.value.roleTemplates.map((template) => {
    return {
      value: template.value ?? "",
      label: template.name,
    };
  })
);

const languageOptions = computed(() =>
  Object.entries(subsetOfLanguages.value).map(([value, label]) => ({
    value,
    label,
  }))
);

const selectedLanguageSummary = computed(() => groupEditDialog.value.languages.map((language) => subsetOfLanguages.value[language] ?? language).join(", "));

function updateShortCode(value: string) {
  groupEditDialog.value.shortCode = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function updateLink(index: number, value: string | number) {
  groupEditDialog.value.links[index] = String(value);
}

function isJoinState(value: string): value is "open" | "request" | "invite" | "closed" {
  return value === "open" || value === "request" || value === "invite" || value === "closed";
}

function isPrivacy(value: string): value is "default" | "private" {
  return value === "default" || value === "private";
}

function isRoleTemplate(value: string): value is "default" | "managedFree" | "managedInvite" | "managedRequest" {
  return value === "default" || value === "managedFree" || value === "managedInvite" || value === "managedRequest";
}

function handleLanguagesChange(value: AcceptableValue | AcceptableValue[]) {
  const languages: string[] = [];
  if (Array.isArray(value)) {
    for (const language of value) {
      if (typeof language === "string") {
        languages.push(language);
      }
    }
  }
  groupEditDialog.value.languages = languages.slice(0, maxLanguages.value);
}

function showGallerySelectDialog(target: GalleryTarget) {
  galleryTarget = target;
  const group = groupEditDialog.value;

  gallerySelectDialog.value = {
    selectedFileId: (target === "banner" ? group.bannerId : group.iconId) ?? "",
    selectedImageUrl: (target === "banner" ? group.bannerUrl : group.iconUrl) ?? "",
    isIconGallerySelectDialog: target === "icon",
    visible: true,
  };
}

function setGroupImage(target: GalleryTarget, { fileId, imageUrl }: { fileId: string; imageUrl: string }) {
  const group = groupEditDialog.value;
  if (target === "banner") {
    group.bannerId = fileId;
    group.bannerUrl = imageUrl;
  } else {
    group.iconId = fileId;
    group.iconUrl = imageUrl;
  }
}

function handleGalleryImageSelect(image: GallerySelectionPayload) {
  setGroupImage(galleryTarget, image);
}

function clearImage(target: GalleryTarget) {
  setGroupImage(target, { fileId: "", imageUrl: "" });
}

function closeDialog() {
  if (!groupEditDialog.value.loading) {
    groupEditDialog.value.visible = false;
  }
}

function handleOpenChange(isOpen: boolean) {
  if (!isOpen) {
    closeDialog();
  }
}

async function saveGroup() {
  if (!canSubmit.value) {
    return;
  }

  const D = groupEditDialog.value;
  const joinState = D.joinState;
  if (!isJoinState(joinState)) {
    return;
  }
  D.loading = true;
  try {
    const commonParams = {
      name: (D.name ?? "").trim(),
      shortCode: D.shortCode ?? "",
      description: (D.description ?? "").trim(),
      joinState,
      ...(D.bannerId ? { bannerId: D.bannerId } : {}),
      ...(D.iconId ? { iconId: D.iconId } : {}),
    };
    let json: Awaited<ReturnType<typeof groupRequest.createGroup>>["json"];
    if (isEditMode.value) {
      const args = await groupRequest.editGroup({
        id: D.groupId,
        ...commonParams,
        languages: D.languages.slice(0, maxLanguages.value),
        rules: (D.rules ?? "").trim(),
        links: D.links.map((link) => link.trim()).filter(Boolean),
        allowGroupJoinPrompt: D.allowGroupJoinPrompt,
      });
      json = args.json;
    } else {
      const privacy = D.privacy;
      const roleTemplate = D.roleTemplate;
      if (!isPrivacy(privacy) || !isRoleTemplate(roleTemplate)) {
        return;
      }
      const args = await groupRequest.createGroup({
        ...commonParams,
        privacy,
        roleTemplate,
      });
      json = args.json;
    }

    const group = applyGroup(json);
    D.visible = false;
    toast.success(t(isEditMode.value ? "dialog.group_edit.edit_success" : "dialog.group_edit.create_success"));
    if (group.id) {
      showGroupDialog(group.id, { forceRefresh: true });
    }
  } catch (error) {
    console.error("Failed to save group:", error);
  } finally {
    D.loading = false;
  }
}
</script>
