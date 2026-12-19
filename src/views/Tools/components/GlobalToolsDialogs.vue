<template>
  <GroupCalendarDialog v-if="hasOpenedGroupCalendar" :visible="groupCalendar" @close="closeDialog('groupCalendar')" />
  <BlockedGroupsDialog v-if="hasOpenedBlockedGroups" :is-blocked-groups-dialog-visible="blockedGroups" @close="closeDialog('blockedGroups')" />
  <GroupInvitesDialog v-if="hasOpenedGroupInvites" :is-group-invites-dialog-visible="groupInvites" @close="closeDialog('groupInvites')" />
  <GroupModerationDialog v-if="hasOpenedGroupModeration" :visible="groupModeration" @close="closeDialog('groupModeration')" />
  <NoteExportDialog v-if="hasOpenedNoteExport" :is-note-export-dialog-visible="noteExport" @close="closeDialog('noteExport')" />
  <ExportDiscordNamesDialog v-if="hasOpenedExportDiscordNames" v-model:discord-names-dialog-visible="exportDiscordNames" :friends="friends" />
  <ExportFriendsListDialog v-if="hasOpenedExportFriendsList" v-model:is-export-friends-list-dialog-visible="exportFriendsList" :friends="friends" />
  <ExportAvatarsListDialog v-if="hasOpenedExportAvatarsList" v-model:is-export-avatars-list-dialog-visible="exportAvatarsList" />
  <EditInviteMessageDialog
    v-if="hasOpenedEditInviteMessages"
    v-model:is-edit-invite-messages-dialog-visible="editInviteMessages"
    @close="closeDialog('editInviteMessages')"
  />
  <RegistryBackupDialog v-if="hasOpenedRegistryBackup" />
  <AutoChangeStatusDialog v-if="hasOpenedAutoChangeStatus" :is-auto-change-status-dialog-visible="autoChangeStatus" @close="closeDialog('autoChangeStatus')" />
  <ModerationReportsDialog
    v-if="hasOpenedModerationReports"
    :is-moderation-reports-dialog-visible="moderationReports"
    @close="closeDialog('moderationReports')"
  />
  <PurchaseHistoryDialog v-if="hasOpenedPurchaseHistory" :is-purchase-history-dialog-visible="purchaseHistory" @close="closeDialog('purchaseHistory')" />
  <CreatorEarningsDialog v-if="hasOpenedCreatorEarnings" :is-visible="creatorEarnings" @close="closeDialog('creatorEarnings')" />
  <InfoPushDialog v-if="hasOpenedInfoPush" :is-info-push-dialog-visible="infoPush" @close="closeDialog('infoPush')" />
  <SetAvatarTagsDialog
    v-if="hasOpenedSetAvatarTags"
    :set-avatar-tags-dialog="{ visible: setAvatarTags, avatarId: setAvatarTagsAvatarId }"
    @update:set-avatar-tags-dialog="closeSetAvatarTagsDialog"
  />
</template>

<script setup lang="ts">
import { defineAsyncComponent } from "vue";
import { storeToRefs } from "pinia";

import { useLazyOpen } from "../../../composables/use-lazy-open";
import { useFriendStore } from "../../../stores/friend";
import { useToolsStore } from "../../../stores/tools";
import { useVrcxStore } from "../../../stores/vrcx";

const AutoChangeStatusDialog = defineAsyncComponent(() => import("../dialogs/AutoChangeStatusDialog.vue"));
const RegistryBackupDialog = defineAsyncComponent(() => import("../dialogs/RegistryBackupDialog.vue"));
const BlockedGroupsDialog = defineAsyncComponent(() => import("../dialogs/BlockedGroupsDialog.vue"));
const CreatorEarningsDialog = defineAsyncComponent(() => import("../dialogs/CreatorEarningsDialog.vue"));
const EditInviteMessageDialog = defineAsyncComponent(() => import("../dialogs/EditInviteMessagesDialog.vue"));
const ExportAvatarsListDialog = defineAsyncComponent(() => import("../dialogs/ExportAvatarsListDialog.vue"));
const ExportDiscordNamesDialog = defineAsyncComponent(() => import("../dialogs/ExportDiscordNamesDialog.vue"));
const ExportFriendsListDialog = defineAsyncComponent(() => import("../dialogs/ExportFriendsListDialog.vue"));
const GroupCalendarDialog = defineAsyncComponent(() => import("../dialogs/GroupCalendarDialog.vue"));
const GroupInvitesDialog = defineAsyncComponent(() => import("../dialogs/GroupInvitesDialog.vue"));
const GroupModerationDialog = defineAsyncComponent(() => import("../dialogs/GroupModerationDialog.vue"));
const InfoPushDialog = defineAsyncComponent(() => import("../dialogs/InfoPushDialog.vue"));
const ModerationReportsDialog = defineAsyncComponent(() => import("../dialogs/ModerationReportsDialog.vue"));
const PurchaseHistoryDialog = defineAsyncComponent(() => import("../dialogs/PurchaseHistoryDialog.vue"));
const NoteExportDialog = defineAsyncComponent(() => import("../dialogs/NoteExportDialog.vue"));
const SetAvatarTagsDialog = defineAsyncComponent(() => import("../../../components/dialogs/AvatarDialog/SetAvatarTagsDialog.vue"));

const { friends } = storeToRefs(useFriendStore());
const toolsStore = useToolsStore();
const vrcxStore = useVrcxStore();
const {
  autoChangeStatus,
  blockedGroups,
  creatorEarnings,
  editInviteMessages,
  exportAvatarsList,
  exportDiscordNames,
  exportFriendsList,
  groupCalendar,
  groupInvites,
  groupModeration,
  infoPush,
  moderationReports,
  purchaseHistory,
  noteExport,
  setAvatarTags,
  setAvatarTagsAvatarId,
} = storeToRefs(toolsStore);

const { closeDialog, closeSetAvatarTagsDialog } = toolsStore;

const hasOpenedGroupCalendar = useLazyOpen(() => groupCalendar.value);
const hasOpenedBlockedGroups = useLazyOpen(() => blockedGroups.value);
const hasOpenedGroupInvites = useLazyOpen(() => groupInvites.value);
const hasOpenedGroupModeration = useLazyOpen(() => groupModeration.value);
const hasOpenedNoteExport = useLazyOpen(() => noteExport.value);
const hasOpenedExportDiscordNames = useLazyOpen(() => exportDiscordNames.value);
const hasOpenedExportFriendsList = useLazyOpen(() => exportFriendsList.value);
const hasOpenedExportAvatarsList = useLazyOpen(() => exportAvatarsList.value);
const hasOpenedEditInviteMessages = useLazyOpen(() => editInviteMessages.value);
const hasOpenedRegistryBackup = useLazyOpen(() => vrcxStore.isRegistryBackupDialogVisible);
const hasOpenedAutoChangeStatus = useLazyOpen(() => autoChangeStatus.value);
const hasOpenedModerationReports = useLazyOpen(() => moderationReports.value);
const hasOpenedPurchaseHistory = useLazyOpen(() => purchaseHistory.value);
const hasOpenedCreatorEarnings = useLazyOpen(() => creatorEarnings.value);
const hasOpenedInfoPush = useLazyOpen(() => infoPush.value);
const hasOpenedSetAvatarTags = useLazyOpen(() => setAvatarTags.value);
</script>
