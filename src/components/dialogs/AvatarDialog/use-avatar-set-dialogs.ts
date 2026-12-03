import { nextTick, ref } from "vue";
import type { Ref } from "vue";
import type { useAvatarStore } from "../../../stores/avatar";
import { logError } from "../../../stores/vrcx-messages";
import type { SetAvatarStylesState } from "./avatar-dialog-types";

type AvatarDialogState = ReturnType<typeof useAvatarStore>["avatarDialog"];

export function useAvatarSetDialogs(avatarDialog: Ref<AvatarDialogState>) {
  const setAvatarStylesDialog = ref<SetAvatarStylesState>({
    visible: false,
    loading: false,
    avatarId: "",
    initialPrimaryStyle: "",
    initialSecondaryStyle: "",
    primaryStyle: "",
    secondaryStyle: "",
    availableAvatarStyles: [],
    availableAvatarStylesMap: new Map(),
    initialTags: [],
    authorTags: "",
  });

  function showSetAvatarStylesDialog() {
    const D = setAvatarStylesDialog.value;
    D.visible = true;
    D.loading = true;
    D.avatarId = avatarDialog.value.id;
    D.primaryStyle = avatarDialog.value.ref.styles?.primary ?? "";
    D.secondaryStyle = avatarDialog.value.ref.styles?.secondary ?? "";
    D.initialPrimaryStyle = D.primaryStyle;
    D.initialSecondaryStyle = D.secondaryStyle;
    D.initialTags = avatarDialog.value.ref.tags ?? [];
    D.authorTags = "";
    for (const tag of D.initialTags) {
      if (tag.startsWith("author_tag_")) {
        if (D.authorTags) {
          D.authorTags += ",";
        }
        D.authorTags += tag.substring(11);
      }
    }
    void nextTick(() => {
      D.loading = false;
    }).catch(logError);
  }

  return {
    setAvatarStylesDialog,
    showSetAvatarStylesDialog,
  };
}
