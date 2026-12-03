<template>
  <Dialog v-model:open="moderateGroupDialog.visible">
    <DialogContent class="sm:max-w-112.5">
      <DialogHeader>
        <DialogTitle>{{ t("dialog.moderate_group.header") }}</DialogTitle>
      </DialogHeader>

      <div v-if="moderateGroupDialog.visible">
        <div class="box-border flex items-center p-1.5 text-[13px] cursor-default">
          <div class="relative inline-block flex-none size-9 mr-2.5">
            <img class="size-full rounded-full object-cover" :src="userImage(moderateGroupDialog.userObject)" loading="lazy" />
          </div>
          <div class="flex-1 overflow-hidden">
            <span
              v-if="moderateGroupDialog.userObject.id"
              class="block truncate font-medium leading-[18px] text-[color:var(--user-colour)]"
              :style="{ '--user-colour': moderateGroupDialog.userObject.$userColour }"
              v-text="moderateGroupDialog.userObject.displayName"
            ></span>
            <span v-else v-text="moderateGroupDialog.userId"></span>
          </div>
        </div>

        <div class="mt-4 w-full">
          <VirtualCombobox
            :model-value="moderateGroupDialog.groupId"
            :groups="groupPickerGroups"
            :placeholder="t('dialog.moderate_group.choose_group_placeholder')"
            :search-placeholder="t('dialog.moderate_group.choose_group_placeholder')"
            :close-on-select="true"
            @update:model-value="setGroupId"
          >
            <template #item="{ item, selected }">
              <div class="flex w-full items-center gap-2">
                <img :src="groupIconUrls.get(String(item.value))" loading="lazy" class="size-5 rounded-sm" />
                <span class="truncate text-sm" v-text="item.label"></span>
                <span v-if="selected" class="ml-auto opacity-70">✓</span>
              </div>
            </template>
          </VirtualCombobox>
        </div>
      </div>

      <DialogFooter>
        <Button variant="outline" :disabled="!canViewGroupHistory" @click="showGroupHistory">
          {{ t("dialog.group_member_moderation.group_history") }}
        </Button>
        <Button
          :disabled="!moderateGroupDialog.userId || !moderateGroupDialog.groupId"
          @click="
            showGroupMemberModerationDialog(moderateGroupDialog.groupId, moderateGroupDialog.userId);
            moderateGroupDialog.visible = false;
          "
        >
          {{ t("dialog.moderate_group.moderation_tools") }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import Dialog from "@/components/ui/dialog/Dialog.vue";
import DialogContent from "@/components/ui/dialog/DialogContent.vue";
import DialogFooter from "@/components/ui/dialog/DialogFooter.vue";
import DialogHeader from "@/components/ui/dialog/DialogHeader.vue";
import DialogTitle from "@/components/ui/dialog/DialogTitle.vue";
import { computed, watch } from "vue";
import Button from "@/components/ui/button/Button.vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";

import { hasGroupModerationPermission, hasGroupPermission } from "../../shared/utils/group";
import { useUserDisplay } from "../../composables/use-user-display";
import VirtualCombobox from "../ui/virtual-combobox/VirtualCombobox.vue";
import { queryRequest } from "../../api/query-request";
import { useGroupStore } from "../../stores/group";
import { logFailure } from "../../stores/log-failure";
import { showGroupMemberModerationDialog } from "../../coordinators/group-dialog-coordinator";

const { userImage } = useUserDisplay();
const { currentUserGroups, moderateGroupDialog } = storeToRefs(useGroupStore());
const { t } = useI18n();

const groupsWithModerationPermission = computed(() => {
  return Array.from(currentUserGroups.value.values()).filter((group) => hasGroupModerationPermission(group));
});

const groupPickerGroups = computed(() => [
  {
    key: "groups",
    label: t("dialog.moderate_group.header"),
    items: groupsWithModerationPermission.value.map((group) => ({
      value: group.id ?? "",
      label: group.name ?? "",
      search: group.name ?? "",
    })),
  },
]);

const groupIconUrls = computed(
  () => new Map(groupsWithModerationPermission.value.map((group): [string, string | undefined] => [group.id ?? "", group.iconUrl ?? undefined]))
);

const canViewGroupHistory = computed(() => {
  const D = moderateGroupDialog.value;
  return Boolean(D.userId) && hasGroupPermission(currentUserGroups.value.get(D.groupId), "group-audit-view");
});

function showGroupHistory() {
  const D = moderateGroupDialog.value;
  showGroupMemberModerationDialog(D.groupId, "", "", {
    id: D.userId,
    displayName: D.userObject.displayName ?? D.userId,
  });
  D.visible = false;
}

function setGroupId(selectedGroupId: unknown) {
  moderateGroupDialog.value.groupId = typeof selectedGroupId === "string" ? selectedGroupId : "";
}

watch(
  () => {
    return moderateGroupDialog.value.visible;
  },
  (isVisible) => {
    if (isVisible) {
      initDialog();
    }
  }
);

function initDialog() {
  const D = moderateGroupDialog.value;
  if (D.groupId) {
    queryRequest
      .fetch("group", {
        groupId: D.groupId,
      })
      .then((args) => {
        D.groupName = args.ref.name ?? "";
      })
      .catch(() => {
        D.groupId = "";
      });
  }

  if (D.userId) {
    void queryRequest
      .fetch("user.dialog", { userId: D.userId })
      .then((args) => {
        D.userObject = args.ref;
      })
      .catch(logFailure("Loading the user for the moderation dialog failed:"));
  }
}
</script>
