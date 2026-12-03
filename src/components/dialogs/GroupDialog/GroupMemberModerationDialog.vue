<template>
  <div class="flex-1 min-h-0 flex flex-col">
    <DialogHeader class="sr-only">
      <DialogTitle>{{ t("dialog.group_member_moderation.header") }}</DialogTitle>
    </DialogHeader>

    <div class="flex flex-1 min-h-0 gap-4">
      <div class="flex flex-1 min-w-0 min-h-0 flex-col">
        <div class="flex items-baseline gap-2 mb-1">
          <h3 class="m-0 truncate">{{ groupMemberModeration.groupRef.name }}</h3>
          <span class="text-sm text-muted-foreground shrink-0">
            {{ groupMemberModeration.groupRef.memberCount }}
            {{ t("dialog.group_member_moderation.members") }}
          </span>
        </div>
        <TabsUnderline
          v-model="groupMemberModeration.activeTab"
          default-value="members"
          fill
          class="flex-1"
          :items="groupModerationTabs"
          :unmount-on-hide="false"
          @update:model-value="tabClick"
        >
          <template #members>
            <GroupModerationMembersTab
              :loading="isGroupMembersLoading"
              :load-all-active="isLoadingAllGroupMembers"
              :table-data="tables.members"
              :group-ref="groupMemberModeration.groupRef"
              :member-sort-order="memberSortOrder"
              :member-filter="memberFilter"
              :member-search="memberSearch"
              :sorting-options="groupDialogSortingOptions"
              :filter-options="groupDialogFilterOptions"
              :page-sizes="pageSizes"
              :column-context="membersColumnContext"
              :handle-page-change="(val: number) => (tables.members.pageIndex = Math.max(0, val - 1))"
              @refresh="loadAllGroupMembers()"
              @stop="stopLoadAllGroupMembers"
              @update:member-search="memberSearch = $event"
              @search="groupMembersSearch"
              @sort-change="setGroupMemberSortOrder"
              @filter-change="setGroupMemberFilter"
              @select-all="selectAll"
              @show-history="handleShowHistory"
            />
          </template>

          <template #bans>
            <GroupModerationBansTab
              :loading="isGroupMembersLoading"
              :table-data="tables.bans"
              :group-ref="groupMemberModeration.groupRef"
              :page-sizes="pageSizes"
              :column-context="bansColumnContext"
              :handle-page-change="(val: number) => (tables.bans.pageIndex = Math.max(0, val - 1))"
              @refresh="getAllGroupBans(groupMemberModeration.id)"
              @select-all="selectAll"
              @export="isGroupBansExportDialogVisible = true"
              @import="isGroupBansImportDialogVisible = true"
              @show-history="handleShowHistory"
            />
          </template>

          <template #invites>
            <GroupModerationInvitesTab
              :loading="isGroupMembersLoading"
              :invites-table="tables.invites"
              :join-requests-table="tables.joinRequests"
              :blocked-table="tables.blocked"
              :group-ref="groupMemberModeration.groupRef"
              :progress-current="progressCurrent"
              :page-sizes="pageSizes"
              :column-context="invitesColumnContext"
              :handle-page-change="(val: number) => (tables.invites.pageIndex = Math.max(0, val - 1))"
              @refresh="getAllGroupInvitesAndJoinRequests(groupMemberModeration.id)"
              @select-all="selectAll"
              @delete-sent-invite="handleDeleteSentInvite"
              @accept-invite-request="handleAcceptInviteRequest"
              @reject-invite-request="handleRejectInviteRequest"
              @block-join-request="handleBlockJoinRequest"
              @delete-blocked-request="handleDeleteBlockedRequest"
              @show-history="handleShowHistory"
            />
          </template>

          <template #logs>
            <GroupModerationLogsTab
              :loading="isGroupMembersLoading"
              :table-data="tables.logs"
              :audit-log-types="groupMemberModeration.auditLogTypes"
              :page-sizes="pageSizes"
              :column-context="logsColumnContext"
              :handle-page-change="(val: number) => (tables.logs.pageIndex = Math.max(0, val - 1))"
              @refresh="getAllGroupLogs(groupMemberModeration.id)"
              @export="isGroupLogsExportDialogVisible = true"
            />
          </template>
        </TabsUnderline>
      </div>

      <aside class="flex w-80 shrink-0 min-h-0 flex-col border-l pl-4">
        <GroupModerationBulkActions
          :select-user-id="selectUserId"
          :selected-users-array="groupMemberModeration.selectedUsersArray"
          :selected-roles="selectedRoles"
          :note="note"
          :progress-current="progressCurrent"
          :progress-total="progressTotal"
          :group-ref="groupMemberModeration.groupRef"
          @update:select-user-id="selectUserId = $event"
          @update:note="note = $event"
          @update:selected-roles="selectedRoles = $event"
          @select-user="handleSelectUser"
          @clear-all="clearAllSelected"
          @delete-user="deleteSelectedUser"
          @add-roles="handleAddRoles"
          @remove-roles="handleRemoveRoles"
          @save-note="handleSaveNote"
          @kick="handleKick"
          @ban="handleBan"
          @unban="handleUnban"
          @cancel-progress="progressTotal = 0"
        />
      </aside>
    </div>

    <group-member-moderation-export-dialog
      v-model:is-group-logs-export-dialog-visible="isGroupLogsExportDialogVisible"
      :group-logs-moderation-table="tables.logs"
    />

    <group-member-moderation-ban-export-dialog
      v-model:is-group-bans-export-dialog-visible="isGroupBansExportDialogVisible"
      :group-bans-moderation-table="tables.bans"
    />

    <group-member-moderation-ban-import-dialog
      v-model:is-group-bans-import-dialog-visible="isGroupBansImportDialogVisible"
      :group-id="groupMemberModeration.id"
      @imported="getAllGroupBans(groupMemberModeration.id)"
    />
  </div>
</template>

<script setup lang="ts">
import DialogHeader from "@/components/ui/dialog/DialogHeader.vue";
import DialogTitle from "@/components/ui/dialog/DialogTitle.vue";
import { computed, ref, watch } from "vue";
import TabsUnderline from "@/components/ui/tabs/TabsUnderline.vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";

import { useAppearanceSettingsStore } from "../../../stores/settings/appearance";
import { useGalleryStore } from "../../../stores/gallery";
import { useGroupStore } from "../../../stores/group";
import { useUserStore } from "../../../stores/user";
import { applyGroupMember, handleGroupMember } from "../../../coordinators/group-coordinator";
import { handleGroupMemberProps } from "../../../coordinators/group-membership-coordinator";
import { hasGroupPermission } from "../../../shared/utils/group";
import { useUserDisplay } from "../../../composables/use-user-display";
import { groupDialogFilterOptions, groupDialogSortingOptions } from "../../../shared/constants/group";
import { groupRequest } from "../../../api/group";
import { AUDIT_LOG_MAX_DAYS, resolveRoleNames } from "./group-moderation-utils";
import { useGroupBatchOperations, type GroupRoleChangeArgs } from "./use-group-batch-operations";
import { useGroupModerationData } from "./use-group-moderation-data";
import { useGroupModerationSelection } from "./use-group-moderation-selection";

import dayjs from "dayjs";
import GroupMemberModerationBanExportDialog from "./GroupMemberModerationBanExportDialog.vue";
import GroupMemberModerationBanImportDialog from "./GroupMemberModerationBanImportDialog.vue";
import GroupMemberModerationExportDialog from "./GroupMemberModerationExportDialog.vue";
import GroupModerationBansTab from "./GroupModerationBansTab.vue";
import GroupModerationBulkActions from "./GroupModerationBulkActions.vue";
import GroupModerationInvitesTab from "./GroupModerationInvitesTab.vue";
import GroupModerationLogsTab from "./GroupModerationLogsTab.vue";
import GroupModerationMembersTab from "./GroupModerationMembersTab.vue";
import { showUserDialog } from "../../../coordinators/user-coordinator";

const { userImage, userImageFull } = useUserDisplay();
const appearanceSettingsStore = useAppearanceSettingsStore();
const { randomUserColours } = storeToRefs(appearanceSettingsStore);

const { currentUser } = storeToRefs(useUserStore());
const { groupDialog, groupMemberModeration } = storeToRefs(useGroupStore());
const { showFullscreenImageDialog } = useGalleryStore();
const { t } = useI18n();

const groupModerationTabs = computed(() => [
  { value: "members", label: t("dialog.group_member_moderation.members") },
  {
    value: "bans",
    label: t("dialog.group_member_moderation.bans"),
    disabled: !hasGroupPermission(groupMemberModeration.value.groupRef, "group-bans-manage"),
  },
  {
    value: "invites",
    label: t("dialog.group_member_moderation.invites"),
    disabled: !hasGroupPermission(groupMemberModeration.value.groupRef, "group-invites-manage"),
  },
  {
    value: "logs",
    label: t("dialog.group_member_moderation.logs"),
    disabled: !hasGroupPermission(groupMemberModeration.value.groupRef, "group-audit-view"),
  },
]);

const pageSizes = computed(() => appearanceSettingsStore.tablePageSizes);

const tables = groupMemberModeration.value.tables;

const { setSelectedUsers, deselectedUsers, onSelectionChange, deleteSelectedUser, clearAllSelected, selectAll } = useGroupModerationSelection(
  groupMemberModeration.value
);

const rolesText = (roleIds: string[] | null | undefined) => resolveRoleNames(roleIds, groupMemberModeration.value.groupRef.roles ?? []);

const membersColumnContext = computed(() => ({
  randomUserColours,
  rolesText,
  userImage,
  userImageFull,
  onShowFullscreenImage: (imageUrl: string) => showFullscreenImageDialog(imageUrl, ""),
  onShowUser: showUserDialog,
  onSelectionChange,
}));

const bansColumnContext = computed(() => ({
  randomUserColours,
  rolesText,
  userImage,
  userImageFull,
  onShowFullscreenImage: (imageUrl: string) => showFullscreenImageDialog(imageUrl, ""),
  onShowUser: showUserDialog,
  onSelectionChange,
}));

const invitesColumnContext = computed(() => ({
  randomUserColours,
  userImage,
  userImageFull,
  onShowFullscreenImage: (imageUrl: string) => showFullscreenImageDialog(imageUrl, ""),
  onShowUser: showUserDialog,
  onSelectionChange,
}));

const logsColumnContext = computed(() => ({
  onShowUser: showUserDialog,
}));

const {
  isGroupMembersLoading,
  isLoadingAllGroupMembers,
  memberFilter,
  memberSortOrder,
  memberSearch,
  loadAllGroupMembers,
  stopLoadAllGroupMembers,
  setGroupMemberSortOrder,
  setGroupMemberFilter,
  groupMembersSearch,
  selectGroupMemberUserId,
  addGroupMemberToSelection,
  getAllGroupBans,
  getAllGroupLogs,
  getAllGroupInvitesAndJoinRequests,
} = useGroupModerationData({
  groupMemberModeration,
  currentUser,
  applyGroupMember,
  handleGroupMember,
  tables,
  selection: { selectedUsers: groupMemberModeration.value.selectedUsers, setSelectedUsers },
  groupRequest,
});

function handleGroupMemberRoleChange(args: GroupRoleChangeArgs) {
  if (groupDialog.value.id === args.params.groupId) {
    groupDialog.value.members.forEach((member) => {
      if (member.userId === args.params.userId) {
        member.roleIds = args.json;
      }
    });
  }
}

const {
  progressCurrent,
  progressTotal,
  groupMembersBan,
  groupMembersUnban,
  groupMembersKick,
  groupMembersSaveNote,
  groupMembersRemoveRoles,
  groupMembersAddRoles,
  groupMembersDeleteSentInvite,
  groupMembersAcceptInviteRequest,
  groupMembersRejectInviteRequest,
  groupMembersBlockJoinRequest,
  groupMembersDeleteBlockedRequest,
} = useGroupBatchOperations({
  currentUser,
  groupMemberModeration,
  deselectedUsers,
  groupRequest,
  handleGroupMemberRoleChange,
  handleGroupMemberProps,
});

const selectUserId = ref("");
const selectedRoles = ref<string[]>([]);
const note = ref("");
const isGroupLogsExportDialogVisible = ref(false);
const isGroupBansExportDialogVisible = ref(false);
const isGroupBansImportDialogVisible = ref(false);

function handleBan() {
  groupMembersBan({
    onComplete: () => {
      getAllGroupBans(groupMemberModeration.value.id).catch(console.error);
    },
  }).catch(console.error);
}
function handleUnban() {
  groupMembersUnban({
    onComplete: () => {
      getAllGroupBans(groupMemberModeration.value.id).catch(console.error);
    },
  }).catch(console.error);
}
function handleKick() {
  groupMembersKick({
    onComplete: () => {
      loadAllGroupMembers({ restart: true }).catch(console.error);
    },
  }).catch(console.error);
}
function handleSaveNote() {
  groupMembersSaveNote(note.value).catch(console.error);
}
function handleAddRoles() {
  groupMembersAddRoles(selectedRoles.value).catch(console.error);
}
function handleRemoveRoles() {
  groupMembersRemoveRoles(selectedRoles.value).catch(console.error);
}
function handleDeleteSentInvite() {
  groupMembersDeleteSentInvite({
    onComplete: () => {
      getAllGroupInvitesAndJoinRequests(groupMemberModeration.value.id).catch(console.error);
    },
  }).catch(console.error);
}
function handleAcceptInviteRequest() {
  groupMembersAcceptInviteRequest({
    onComplete: () => {
      getAllGroupInvitesAndJoinRequests(groupMemberModeration.value.id).catch(console.error);
    },
  }).catch(console.error);
}
function handleRejectInviteRequest() {
  groupMembersRejectInviteRequest({
    onComplete: () => {
      getAllGroupInvitesAndJoinRequests(groupMemberModeration.value.id).catch(console.error);
    },
  }).catch(console.error);
}
function handleBlockJoinRequest() {
  groupMembersBlockJoinRequest({
    onComplete: () => {
      getAllGroupInvitesAndJoinRequests(groupMemberModeration.value.id).catch(console.error);
    },
  }).catch(console.error);
}
function handleDeleteBlockedRequest() {
  groupMembersDeleteBlockedRequest({
    onComplete: () => {
      getAllGroupInvitesAndJoinRequests(groupMemberModeration.value.id).catch(console.error);
    },
  }).catch(console.error);
}
async function handleSelectUser() {
  await selectGroupMemberUserId(selectUserId.value);
  selectUserId.value = "";
}
function handleShowHistory(userId: string, displayName: string) {
  groupMemberModeration.value.activeTab = "logs";
  tables.logs.targetIds = [userId];
  tables.logs.targetDisplayName = displayName;
  tables.logs.actorIds = [];
  tables.logs.actorDisplayName = "";
  tables.logs.startDate = dayjs().subtract(AUDIT_LOG_MAX_DAYS, "day").startOf("day").toISOString();
  tables.logs.endDate = dayjs().endOf("day").toISOString();
  getAllGroupLogs(groupMemberModeration.value.id).catch(console.error);
}

function tabClick(newTab: string | number) {
  groupMemberModeration.value.activeTab = String(newTab);
}

watch(
  () => groupMemberModeration.value.visible,
  (isVisible) => {
    if (isVisible) {
      if (groupMemberModeration.value.openWithUserId) {
        addGroupMemberToSelection(groupMemberModeration.value.openWithUserId).catch(console.error);
      }
    }
  },
  { immediate: true }
);

watch(
  () => groupMemberModeration.value.groupRef,
  () => {
    const D = groupMemberModeration.value;
    if (D.loadInvitesOnOpen && D.activeTab === "invites") {
      D.loadInvitesOnOpen = false;
      getAllGroupInvitesAndJoinRequests(D.id).catch(console.error);
    }
    if (D.openWithHistoryUser && D.groupRef.id) {
      if (hasGroupPermission(D.groupRef, "group-audit-view")) {
        handleShowHistory(D.openWithHistoryUser.id, D.openWithHistoryUser.displayName);
      }
      D.openWithHistoryUser = null;
    }
  },
  { immediate: true }
);
</script>
