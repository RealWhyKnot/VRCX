import { computed, nextTick, ref } from "vue";
import type { Ref } from "vue";
import { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";
import type { GroupUserVisibility } from "vrchat";

import { useOptionKeySelect } from "../../../composables/use-option-key-select";
import { leaveGroup, saveInGameGroupOrder, setGroupVisibility, updateInGameGroupOrder } from "../../../coordinators/group-membership-coordinator";
import type { useGroupStore } from "../../../stores/group";
import { logError } from "../../../stores/notification/errors";
import type { useUserStore } from "../../../stores/user";
import type { UserDialogGroup, UserSorting } from "../../../stores/user-state";
import { compareByMemberCount, compareByName } from "../../../shared/utils/compare";
import { userDialogGroupSortingOptions } from "../../../shared/constants/user";
import { moveGroupInOrder, normalizeGroupOrder } from "../../../shared/utils/group-order";
import type { VrcxGroup } from "../../../types/vrcx";

type UserDialogGroupEditingDeps = {
  userDialog: Ref<ReturnType<typeof useUserStore>["userDialog"]>;
  currentUser: Ref<ReturnType<typeof useUserStore>["currentUser"]>;
  currentUserGroups: Ref<ReturnType<typeof useGroupStore>["currentUserGroups"]>;
  inGameGroupOrder: Ref<ReturnType<typeof useGroupStore>["inGameGroupOrder"]>;
};

export function useUserDialogGroupEditing({ userDialog, currentUser, currentUserGroups, inGameGroupOrder }: UserDialogGroupEditingDeps) {
  const { t } = useI18n();
  let savedOrder: string[] = [];
  let latestSave: Promise<boolean> | undefined;
  const userDialogGroupEditMode = ref(false);
  const isGroupOrderLoading = ref(false);
  const userDialogGroupEditGroups = ref<VrcxGroup[]>([]);
  const userDialogGroupEditSelectedGroupIds = ref(new Set<string>());
  const userDialogGroupAllSelected = computed(
    () => userDialogGroupEditGroups.value.length > 0 && userDialogGroupEditSelectedGroupIds.value.size === userDialogGroupEditGroups.value.length
  );
  const inGamePositions = computed(() => new Map(inGameGroupOrder.value.map((id, index) => [id, index])));

  const { selectedKey: userDialogGroupSortingKey, selectByKey: setUserDialogGroupSortingByKey } = useOptionKeySelect(
    userDialogGroupSortingOptions,
    () => userDialog.value.groupSorting,
    setUserDialogGroupSorting
  );

  function selectUserDialogGroupSorting(value: unknown) {
    if (typeof value === "string") {
      setUserDialogGroupSortingByKey(value);
    }
  }

  function setUserDialogGroupSorting(sortOrder: UserSorting) {
    const D = userDialog.value;
    if (D.groupSorting.value === sortOrder.value) {
      return;
    }
    D.groupSorting = sortOrder;
    sortCurrentUserGroups().catch(logError);
  }

  const groupUserVisibilityValues = ["visible", "friends", "hidden"] as const satisfies readonly GroupUserVisibility[];

  function toGroupUserVisibility(value: unknown): GroupUserVisibility | undefined {
    return groupUserVisibilityValues.find((option) => option === value);
  }

  function sortGroupsByInGame(a: UserDialogGroup, b: UserDialogGroup) {
    const positions = inGamePositions.value;
    return (positions.get(a.id ?? "") ?? positions.size) - (positions.get(b.id ?? "") ?? positions.size);
  }

  async function sortCurrentUserGroups() {
    const D = userDialog.value;
    const groups = D.userGroups;
    const order = D.groupSorting.value;

    let sortMethod: (a: UserDialogGroup, b: UserDialogGroup) => number = () => 0;

    switch (order) {
      case "alphabetical":
        sortMethod = compareByName;
        break;
      case "members":
        sortMethod = compareByMemberCount;
        break;
      case "inGame":
        sortMethod = sortGroupsByInGame;
        await updateInGameGroupOrder();
        break;
    }

    if (groups !== D.userGroups || order !== D.groupSorting.value) return;
    groups.groups.sort(sortMethod);
    groups.ownGroups.sort(sortMethod);
    groups.mutualGroups.sort(sortMethod);
    groups.remainingGroups.sort(sortMethod);
  }

  function resetGroupEditing() {
    userDialogGroupEditMode.value = false;
    userDialogGroupEditGroups.value = [];
    userDialogGroupEditSelectedGroupIds.value.clear();
  }

  async function exitEditModeCurrentUserGroups() {
    resetGroupEditing();
    await sortCurrentUserGroups();
  }

  async function editModeCurrentUserGroups() {
    const groups = userDialog.value.userGroups;
    const userId = currentUser.value.id;
    const canEdit = () => userDialog.value.id === userId && currentUser.value.id === userId && !userDialog.value.isGroupsLoading;
    if (!userId || !canEdit() || isGroupOrderLoading.value || userDialogGroupEditMode.value) return;
    isGroupOrderLoading.value = true;
    try {
      await updateInGameGroupOrder();
    } finally {
      isGroupOrderLoading.value = false;
    }
    if (groups !== userDialog.value.userGroups || !canEdit()) return;
    userDialogGroupEditGroups.value = Array.from(currentUserGroups.value.values());
    savedOrder = normalizeGroupOrder(
      inGameGroupOrder.value,
      userDialogGroupEditGroups.value.map((group) => group.id ?? "")
    );
    inGameGroupOrder.value = savedOrder.slice();
    userDialogGroupEditGroups.value.sort(sortGroupsByInGame);
    userDialogGroupEditMode.value = true;
  }

  function sortEditedGroups() {
    const focused = document.activeElement;
    userDialogGroupEditGroups.value.sort(sortGroupsByInGame);
    if (focused instanceof HTMLElement && focused !== document.body) {
      nextTick(() => {
        if (focused.isConnected && document.activeElement === document.body) focused.focus();
      }).catch(logError);
    }
  }

  async function moveGroup(groupId: string, target: number) {
    const userId = currentUser.value.id;
    if (!userId || userDialog.value.id !== userId || !userDialogGroupEditMode.value || !moveGroupInOrder(inGameGroupOrder.value, groupId, target)) return;
    const groups = userDialogGroupEditGroups.value;
    sortEditedGroups();
    const order = inGameGroupOrder.value.slice();
    const pending = saveInGameGroupOrder(order);
    latestSave = pending;
    const wasSaved = await pending;
    if (currentUser.value.id !== userId) return;
    if (wasSaved) {
      savedOrder = order;
    } else if (pending === latestSave) {
      inGameGroupOrder.value = savedOrder.slice();
      if (userDialogGroupEditGroups.value === groups) sortEditedGroups();
      toast.error(t("dialog.user.groups.order_save_failed"));
    }
  }

  function selectAllGroups() {
    if (userDialogGroupAllSelected.value) {
      userDialogGroupEditSelectedGroupIds.value.clear();
      return;
    }
    userDialogGroupEditSelectedGroupIds.value = new Set(userDialogGroupEditGroups.value.flatMap((group) => (group.id ? [group.id] : [])));
  }

  const bulkGroupActionValue = ref("");

  function handleBulkGroupAction(value: unknown) {
    if (typeof value !== "string") {
      return;
    }
    bulkGroupActionValue.value = value;

    if (value === "leave") {
      bulkLeaveGroups();
    } else if (value.startsWith("visibility:")) {
      const newVisibility = toGroupUserVisibility(value.slice("visibility:".length));
      bulkSetVisibility(newVisibility);
    }

    nextTick(() => {
      bulkGroupActionValue.value = "";
    }).catch(logError);
  }

  function bulkSetVisibility(newVisibility: GroupUserVisibility | undefined) {
    if (!newVisibility) {
      return;
    }
    for (const groupId of userDialogGroupEditSelectedGroupIds.value) {
      setGroupVisibility(groupId, newVisibility).catch(logError);
    }
  }

  function selectGroupVisibility(groupId: string, value: unknown) {
    const visibility = toGroupUserVisibility(value);
    if (visibility) {
      setGroupVisibility(groupId, visibility).catch(logError);
    }
  }

  function bulkLeaveGroups() {
    for (const groupId of userDialogGroupEditSelectedGroupIds.value) {
      leaveGroup(groupId).catch(logError);
    }
  }

  function toggleGroupSelection(groupId: string) {
    const selected = userDialogGroupEditSelectedGroupIds.value;
    if (groupId && !selected.delete(groupId)) selected.add(groupId);
  }

  function moveGroupUp(groupId: string) {
    moveGroup(groupId, inGameGroupOrder.value.indexOf(groupId) - 1).catch(logError);
  }

  function moveGroupDown(groupId: string) {
    moveGroup(groupId, inGameGroupOrder.value.indexOf(groupId) + 1).catch(logError);
  }

  function moveGroupTop(groupId: string) {
    moveGroup(groupId, 0).catch(logError);
  }

  function moveGroupBottom(groupId: string) {
    moveGroup(groupId, inGameGroupOrder.value.length - 1).catch(logError);
  }

  return {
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
  };
}
