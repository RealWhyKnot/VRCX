<template>
  <div class="flex h-full min-h-0 flex-col overflow-hidden p-2 rounded-xl bg-(--profile-card)">
    <div class="shrink-0 flex flex-wrap items-center gap-2">
      <div class="flex items-center gap-1.5">
        <Button
          class="rounded-full"
          variant="ghost"
          size="icon-sm"
          :aria-label="t('common.actions.refresh')"
          :title="t('common.actions.refresh')"
          :disabled="userDialog.isGroupsLoading"
          @click="getUserGroups(userDialog.id)"
        >
          <Spinner v-if="userDialog.isGroupsLoading" />
          <RefreshCw v-else />
        </Button>
        <span class="whitespace-nowrap text-sm">{{ t("dialog.user.groups.total_count", { count: userDialog.userGroups.groups.length }) }}</span>
        <template v-if="userDialogGroupEditMode">
          <span class="hidden text-xs text-muted-foreground sm:inline">{{ t("dialog.user.groups.hold_shift") }}</span>
        </template>
      </div>
      <Button v-if="userDialogGroupEditMode" variant="outline" size="sm" class="ml-auto" @click="exitEditModeCurrentUserGroups">
        {{ t("dialog.user.groups.exit_edit_mode") }}
      </Button>
      <Button
        v-else-if="currentUser.id === userDialog.id"
        size="sm"
        variant="outline"
        class="ml-auto"
        :disabled="userDialog.isGroupsLoading || isGroupOrderLoading"
        @click="editModeCurrentUserGroups"
      >
        {{ t("dialog.user.groups.edit_mode") }}
      </Button>
      <div v-if="!userDialogGroupEditMode" class="flex min-w-0 flex-1 basis-72 flex-wrap items-center gap-2">
        <Input
          v-model="groupSearchQuery"
          class="h-8 min-w-28 flex-1"
          :aria-label="t('dialog.user.groups.search_placeholder')"
          :placeholder="t('dialog.user.groups.search_placeholder')"
          @click.stop
        />
        <div class="flex min-w-0 items-center gap-1.5">
          <span class="whitespace-nowrap">{{ t("dialog.user.groups.sort_by") }}</span>
          <Select :model-value="userDialogGroupSortingKey" :disabled="userDialog.isGroupsLoading" @update:model-value="selectUserDialogGroupSorting">
            <SelectTrigger size="sm" class="min-w-0" :aria-label="t('dialog.user.groups.sort_by')" @click.stop>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="(item, key) in userDialogGroupSortingOptions"
                :key="String(key)"
                :value="String(key)"
                :disabled="item === userDialogGroupSortingOptions.inGame && userDialog.id !== currentUser.id"
              >
                {{ t(item.name) }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
    <div class="min-h-0 flex-1 overflow-auto">
      <div class="mt-2">
        <template v-if="userDialogGroupEditMode">
          <div class="flex flex-wrap items-start mt-2 mb-4 max-h-[unset]">
            <Select :model-value="bulkGroupActionValue" @update:model-value="handleBulkGroupAction">
              <SelectTrigger size="sm" class="mr-1.5 mb-1.5 max-w-full" :aria-label="t('dialog.group.actions.manage_selected')" @click.stop>
                <SelectValue :placeholder="t('dialog.group.actions.manage_selected')" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="visibility:visible">
                  {{ t("dialog.group.actions.visibility_everyone") }}
                </SelectItem>
                <SelectItem value="visibility:friends">
                  {{ t("dialog.group.actions.visibility_friends") }}
                </SelectItem>
                <SelectItem value="visibility:hidden">
                  {{ t("dialog.group.actions.visibility_hidden") }}
                </SelectItem>
                <SelectItem value="leave">
                  {{ t("dialog.user.groups.leave_group_tooltip") }}
                </SelectItem>
              </SelectContent>
            </Select>

            <Button size="sm" variant="outline" class="p-[7px_16px] mb-1.5" @click="selectAllGroups">
              {{ userDialogGroupAllSelected ? t("dialog.group.actions.deselect_all") : t("dialog.group.actions.select_all") }}
            </Button>

            <div
              v-for="group in userDialogGroupEditGroups"
              :key="group.id"
              class="flex w-full min-w-0 flex-wrap items-center gap-2 border-b border-border py-2 last:border-0"
            >
              <div class="flex min-w-0 grow basis-44 items-center gap-1">
                <Checkbox
                  class="size-6 shrink-0"
                  :aria-label="group.name || group.id"
                  :model-value="userDialogGroupEditSelectedGroupIds.has(group.id ?? '')"
                  @update:model-value="toggleGroupSelection(group.id ?? '')"
                />
                <UserDialogGroupCard class="min-w-0 flex-1" :group="group" />
              </div>
              <div class="flex shrink-0 gap-1">
                <Button
                  v-for="move in moves"
                  :key="move.label"
                  size="icon-sm"
                  variant="outline"
                  :aria-label="t(move.label, { name: group.name || group.id })"
                  :title="t(move.label, { name: group.name || group.id })"
                  @click="group.id && move.run(group.id)"
                >
                  <component :is="move.icon" />
                </Button>
              </div>
              <div class="flex min-w-0 flex-wrap items-center gap-2">
                <Select
                  v-if="group.myMember?.visibility"
                  :model-value="group.myMember.visibility"
                  :disabled="group.privacy !== 'default'"
                  @update:model-value="(value) => selectGroupVisibility(group.id ?? '', value)"
                >
                  <SelectTrigger
                    size="sm"
                    class="min-w-0 max-w-full"
                    :aria-label="t('dialog.user.groups.visibility', { name: group.name || group.id })"
                    @click.stop
                  >
                    <SelectValue
                      :placeholder="
                        group.myMember.visibility === 'visible'
                          ? t('dialog.group.tags.visible')
                          : group.myMember.visibility === 'friends'
                            ? t('dialog.group.tags.friends')
                            : group.myMember.visibility === 'hidden'
                              ? t('dialog.group.tags.hidden')
                              : group.myMember.visibility
                      "
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="visible">
                      {{ t("dialog.group.actions.visibility_everyone") }}
                    </SelectItem>
                    <SelectItem value="friends">
                      {{ t("dialog.group.actions.visibility_friends") }}
                    </SelectItem>
                    <SelectItem value="hidden">
                      {{ t("dialog.group.actions.visibility_hidden") }}
                    </SelectItem>
                  </SelectContent>
                </Select>

                <TooltipWrapper
                  side="right"
                  :content="isSoleGroupOwner(group, currentUser.id) ? t('dialog.group.actions.delete') : t('dialog.user.groups.leave_group_tooltip')"
                >
                  <Button
                    v-if="shiftHeld"
                    class="rounded-full h-6 w-6 ml-1.5"
                    size="icon-sm"
                    variant="outline"
                    :aria-label="isSoleGroupOwner(group, currentUser.id) ? t('dialog.group.actions.delete') : t('dialog.user.groups.leave_group_tooltip')"
                    @click.stop="leaveGroup(group.id ?? '')"
                  >
                    <Trash2 v-if="isSoleGroupOwner(group, currentUser.id)" />
                    <LogOut v-else />
                  </Button>
                  <Button
                    v-else
                    class="rounded-full h-6 w-6 text-red-600 ml-1.5"
                    size="icon-sm"
                    variant="outline"
                    :aria-label="isSoleGroupOwner(group, currentUser.id) ? t('dialog.group.actions.delete') : t('dialog.user.groups.leave_group_tooltip')"
                    @click.stop="leaveGroupPrompt(group.id ?? '')"
                  >
                    <Trash2 v-if="isSoleGroupOwner(group, currentUser.id)" />
                    <LogOut v-else />
                  </Button>
                </TooltipWrapper>
              </div>
            </div>
          </div>
        </template>
        <template v-else-if="groupSearchActive">
          <div class="flex flex-wrap items-start mt-2">
            <UserDialogGroupCard v-for="group in allFilteredGroups" :key="group.id ?? ''" :group="group" />
            <span v-if="!allFilteredGroups.length && !userDialog.isGroupsLoading" class="text-sm text-muted-foreground">{{
              t("common.no_matching_records")
            }}</span>
          </div>
        </template>
        <template v-else>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-base font-bold"
              >{{ t("dialog.user.groups.own_groups") }}
              <span class="text-xs ml-1.5">{{ userDialog.userGroups.ownGroups.length }}/{{ maxOwnedGroups }}</span></span
            >

            <TooltipWrapper v-if="currentUser.id === userDialog.id" :content="createGroupTooltip" side="top">
              <span>
                <Button size="sm" variant="outline" :disabled="!canCreateGroup" @click="showCreateGroupDialog">
                  <Plus />
                  {{ t("dialog.group_edit.create") }}
                </Button>
              </span>
            </TooltipWrapper>
          </div>
          <div class="flex flex-wrap items-start mt-2 mb-4">
            <UserDialogGroupCard v-for="group in userDialog.userGroups.ownGroups" :key="group.id ?? ''" :group="group" />
          </div>
          <template v-if="userDialog.userGroups.mutualGroups.length > 0">
            <span class="text-base font-bold">{{ t("dialog.user.groups.mutual_groups") }}</span>
            <span class="text-xs ml-1.5">{{ userDialog.userGroups.mutualGroups.length }}</span>
            <div class="flex flex-wrap items-start mt-2 mb-4">
              <UserDialogGroupCard v-for="group in userDialog.userGroups.mutualGroups" :key="group.id ?? ''" :group="group" />
            </div>
          </template>
          <template v-if="userDialog.userGroups.remainingGroups.length > 0">
            <span class="text-base font-bold">{{ t("dialog.user.groups.groups") }}</span>
            <span class="text-xs ml-1.5">
              {{ userDialog.userGroups.remainingGroups.length }}
              <template v-if="currentUser.id === userDialog.id && maxJoinedGroups != null">/ {{ maxJoinedGroups }}</template>
            </span>
            <div class="flex flex-wrap items-start mt-2 mb-4">
              <UserDialogGroupCard v-for="group in userDialog.userGroups.remainingGroups" :key="group.id ?? ''" :group="group" />
            </div>
          </template>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ArrowDown, ArrowDownToLine, ArrowUp, ArrowUpToLine, LogOut, Plus, RefreshCw, Trash2 } from "lucide-vue-next";
import Select from "@/components/ui/select/Select.vue";
import SelectContent from "@/components/ui/select/SelectContent.vue";
import SelectItem from "@/components/ui/select/SelectItem.vue";
import SelectTrigger from "@/components/ui/select/SelectTrigger.vue";
import SelectValue from "@/components/ui/select/SelectValue.vue";
import { computed, onScopeDispose, watch } from "vue";
import { toast } from "vue-sonner";
import Button from "@/components/ui/button/Button.vue";
import Checkbox from "@/components/ui/checkbox/Checkbox.vue";
import Input from "@/components/ui/input/Input.vue";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";

import UserDialogGroupCard from "./UserDialogGroupCard.vue";
import { useUserDialogGroupEditing } from "./use-user-dialog-group-editing";
import { useAuthStore } from "../../../stores/auth";
import { useGroupStore } from "../../../stores/group";
import { useUiStore } from "../../../stores/ui";
import { useUserStore } from "../../../stores/user";
import { isSoleGroupOwner, leaveGroup, leaveGroupPrompt, handleGroupList } from "../../../coordinators/group-membership-coordinator";
import { groupRequest } from "../../../api/group";
import { userDialogGroupSortingOptions } from "../../../shared/constants/user";

const { t } = useI18n();
const emit = defineEmits<{ loaded: [userId: string] }>();

const { userDialog, currentUser, isLocalUserVrcPlusSupporter } = storeToRefs(useUserStore());
const groupStore = useGroupStore();
const { currentUserGroups, inGameGroupOrder } = storeToRefs(groupStore);
const { showCreateGroupDialog } = groupStore;
const { cachedConfig } = storeToRefs(useAuthStore());
const { dialogCrumbs, shiftHeld } = storeToRefs(useUiStore());

const {
  userDialogGroupEditMode,
  isGroupOrderLoading,
  userDialogGroupEditGroups,
  userDialogGroupAllSelected,
  userDialogGroupEditSelectedGroupIds,
  userDialogGroupSortingKey,
  selectUserDialogGroupSorting,
  sortCurrentUserGroups,
  resetGroupEditing,
  exitEditModeCurrentUserGroups,
  editModeCurrentUserGroups,
  selectAllGroups,
  bulkGroupActionValue,
  handleBulkGroupAction,
  selectGroupVisibility,
  toggleGroupSelection,
  moveGroupUp,
  moveGroupDown,
  moveGroupTop,
  moveGroupBottom,
} = useUserDialogGroupEditing({ userDialog, currentUser, currentUserGroups, inGameGroupOrder });

const moves = [
  { label: "dialog.user.groups.move_top", icon: ArrowUpToLine, run: moveGroupTop },
  { label: "dialog.user.groups.move_up", icon: ArrowUp, run: moveGroupUp },
  { label: "dialog.user.groups.move_down", icon: ArrowDown, run: moveGroupDown },
  { label: "dialog.user.groups.move_bottom", icon: ArrowDownToLine, run: moveGroupBottom },
] as const;

const userCrumb = computed(() => {
  const crumb = dialogCrumbs.value.at(-1);
  return crumb?.type === "user" && crumb.id === userDialog.value.id ? crumb : undefined;
});
const groupSearchQuery = computed({
  get: () => userCrumb.value?.groupSearch ?? "",
  set(query: string) {
    if (userCrumb.value) userCrumb.value.groupSearch = query;
  },
});
const groupSearchActive = computed(() => groupSearchQuery.value.trim().length > 0);
const maxOwnedGroups = computed(() => cachedConfig.value.constants?.GROUPS?.MAX_OWNED ?? 5);
const maxJoinedGroups = computed(() => {
  const limits = cachedConfig.value.constants?.GROUPS;
  return isLocalUserVrcPlusSupporter.value ? limits?.MAX_JOINED_PLUS : limits?.MAX_JOINED;
});
const isOwnedGroupLimitReached = computed(() => userDialog.value.userGroups.ownGroups.length >= maxOwnedGroups.value);
const canCreateGroup = computed(
  () =>
    currentUser.value.id === userDialog.value.id && !userDialog.value.isGroupsLoading && isLocalUserVrcPlusSupporter.value && !isOwnedGroupLimitReached.value
);
const createGroupTooltip = computed(() => {
  if (!isLocalUserVrcPlusSupporter.value) {
    return t("dialog.user.groups.create_requires_vrc_plus");
  }
  if (isOwnedGroupLimitReached.value) {
    return t("dialog.user.groups.create_limit_reached");
  }
  return undefined;
});
const allFilteredGroups = computed(() => {
  const query = groupSearchQuery.value.trim().toLowerCase();
  if (!query) return [];
  return userDialog.value.userGroups.groups.filter((g) => (g.name ?? "").toLowerCase().includes(query));
});

let loadingUser: string | undefined;

function cancelGroupLoad() {
  if (loadingUser) userDialog.value.isGroupsLoading = false;
  loadingUser = undefined;
}

watch(
  [() => userDialog.value.id, () => currentUser.value.id],
  () => {
    cancelGroupLoad();
    resetGroupEditing();
  },
  { flush: "sync" }
);
onScopeDispose(cancelGroupLoad);

async function getUserGroups(userId: string, shouldReset = false) {
  const dialog = userDialog.value;
  if (!userId || dialog.id !== userId || loadingUser === userId) return;
  loadingUser = userId;
  dialog.isGroupsLoading = true;
  resetGroupEditing();
  const isSelf = currentUser.value.id === userId;
  if (shouldReset) {
    dialog.userGroups = { groups: [], ownGroups: [], mutualGroups: [], remainingGroups: [] };
    if (isSelf) {
      dialog.groupSorting = userDialogGroupSortingOptions.inGame;
    } else if (dialog.groupSorting.value === userDialogGroupSortingOptions.inGame.value) {
      dialog.groupSorting = userDialogGroupSortingOptions.alphabetical;
    }
  }
  const target = dialog.userGroups;
  const active = () => loadingUser === userId && dialog.id === userId && dialog.userGroups === target;
  try {
    const response = await groupRequest.getGroups({ userId });
    if (!active()) return;
    const groups = handleGroupList(response);
    target.groups = groups;
    target.ownGroups = groups.filter((group) => group.ownerId === userId).reverse();
    target.mutualGroups = groups.filter((group) => !isSelf && group.ownerId !== userId && group.mutualGroup).reverse();
    target.remainingGroups = groups.filter((group) => group.ownerId !== userId && (isSelf || !group.mutualGroup)).reverse();
    await sortCurrentUserGroups();
    if (active()) emit("loaded", userId);
  } catch {
    if (active()) toast.error(t("view.tools.my_groups.load_failed"));
  } finally {
    if (active()) cancelGroupLoad();
  }
}

defineExpose({ getUserGroups });
</script>
