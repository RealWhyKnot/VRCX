import { nextTick } from "vue";
import { toast } from "vue-sonner";
import { i18n } from "../plugins/i18n";

import { groupRequest } from "../api/group";
import { queryRequest } from "../api/query-request";
import { database } from "../services/database";
import { FILTER_EVERYONE } from "../shared/constants/group";
import { sanitizeEntityJson } from "../shared/utils/entity-transforms";
import { hasGroupPermission } from "../shared/utils/group";
import { useGroupStore } from "../stores/group";
import { useInstanceStore } from "../stores/instance";
import { useUiStore } from "../stores/ui";
import type { GroupMemberModerationState, GroupModerationHistoryUser } from "../stores/group-types";
import type { Json, VrcxGroup, VrcxInstanceWorld } from "../types/vrcx";
import type { GroupInstance, Instance } from "vrchat";
import { applyGroup, logError, type GroupRoleEntry } from "./group-coordinator";

type GroupDialogInstanceJson = Omit<Json<Instance>, "world"> & { world: VrcxInstanceWorld };
type GroupModerationInstanceJson = Omit<Json<GroupInstance>, "world"> & {
  world?: VrcxInstanceWorld;
  id?: string;
  worldId?: string;
  shortName?: string | null;
};

function crumbLabel(name: string | undefined, fallback: string) {
  if (name) {
    return name;
  }
  return fallback;
}

export function showGroupDialog(groupId: string, options: { forceRefresh?: boolean } = {}) {
  const t = i18n.global.t;
  const groupStore = useGroupStore();
  const uiStore = useUiStore();
  const instanceStore = useInstanceStore();
  if (!groupId) {
    return;
  }
  const isForceRefresh = Boolean(options.forceRefresh);
  const isMainDialogOpen = uiStore.openDialog({
    type: "group",
    id: groupId,
  });
  const D = groupStore.groupDialog;
  D.visible = true;
  if (isMainDialogOpen && D.id === groupId && !isForceRefresh) {
    uiStore.setDialogCrumbLabel("group", D.id, crumbLabel(D.ref.name, D.id));
    instanceStore.applyGroupDialogInstances();
    D.loading = false;
    return;
  }
  D.loading = true;
  D.id = groupId;
  D.inGroup = false;
  D.ownerDisplayName = "";
  D.announcement = {};
  D.posts = [];
  D.postsFiltered = [];
  D.instances = [];
  D.memberRoles = [];
  D.lastVisit = "";
  D.joinCount = 0;
  D.instancesSeen = 0;
  D.lastInstanceSeenAt = "";
  D.memberSearch = "";
  D.memberSearchResults = [];
  D.galleries = {};
  D.listings = [];
  D.members = [];
  D.memberFilter = FILTER_EVERYONE;
  D.calendar = [];
  const cachedRef = groupStore.cachedGroups.get(groupId);
  D.ref = cachedRef ?? {};
  if (cachedRef) {
    D.inGroup = cachedRef.membershipStatus === "member";
    D.loading = false;
    uiStore.setDialogCrumbLabel("group", groupId, crumbLabel(cachedRef.name, groupId));
  }
  const loadGroupRequest = groupRequest.getGroup({
    groupId,
    includeRoles: true,
  });
  if (cachedRef) {
    loadGroupPostsAndCalendar(groupId);
  }

  loadGroupRequest
    .catch((err: unknown) => {
      if (D.id === groupId) {
        D.loading = false;
        D.id = "";
        D.visible = false;
        uiStore.jumpBackDialogCrumb();
        toast.error(t("message.group.load_failed"));
      }
      throw err;
    })
    .then((args) => {
      const ref = args.ref;
      if (D.id === ref.id) {
        D.ref = ref;
        uiStore.setDialogCrumbLabel("group", D.id, crumbLabel(D.ref.name, D.id));
        D.inGroup = ref.membershipStatus === "member";
        D.ownerDisplayName = ref.ownerId ?? "";
        D.visible = true;
        D.loading = false;
        queryRequest
          .fetch("user.dialog", {
            userId: ref.ownerId ?? "",
          })
          .then((ownerArgs) => {
            if (D.id === ref.id) {
              D.ownerDisplayName = ownerArgs.ref.displayName;
            }
          })
          .catch(logError);
        database
          .getLastGroupVisit(D.id)
          .then((r) => {
            if (D.id === ref.id) {
              D.lastVisit = r.created_at;
            }
          })
          .catch(logError);
        database
          .getGroupJoinCount(D.id)
          .then((r) => {
            if (D.id === ref.id) {
              D.joinCount = r.joinCount;
            }
          })
          .catch(logError);
        database
          .getSightingSummary(D.id)
          .then((summary) => {
            if (D.id === ref.id) {
              D.instancesSeen = summary.hostedCount;
              D.lastInstanceSeenAt = summary.lastHostedAt;
            }
          })
          .catch(logError);
        instanceStore.applyGroupDialogInstances();
        getGroupDialogGroup(groupId, ref).catch(logError);
        if (!cachedRef) {
          loadGroupPostsAndCalendar(groupId);
        }
      }
    })
    .catch(logError);
}

export function clearGroupMemberModerationDialog() {
  const groupStore = useGroupStore();
  const D = groupStore.groupMemberModeration;
  D.tables.members.data = [];
  D.tables.members.pageIndex = 0;
  D.tables.bans.data = [];
  D.tables.bans.pageIndex = 0;
  D.tables.invites.data = [];
  D.tables.invites.pageIndex = 0;
  D.tables.joinRequests.data = [];
  D.tables.joinRequests.pageIndex = 0;
  D.tables.blocked.data = [];
  D.tables.blocked.pageIndex = 0;
  D.tables.logs.data = [];
  D.tables.logs.pageIndex = 0;
  D.tables.logs.eventTypes = [];
  D.tables.logs.startDate = "";
  D.tables.logs.endDate = "";
  D.tables.logs.targetIds = [];
  D.tables.logs.targetDisplayName = "";
  D.tables.logs.actorIds = [];
  D.tables.logs.actorDisplayName = "";
  D.tables.logs.requestId++;
}

let moderationOpenRequestId = 0;

export function showGroupMemberModerationDialog(groupId: string, userId = "", inviteTab = "", historyUser: GroupModerationHistoryUser | null = null) {
  const uiStore = useUiStore();
  const groupStore = useGroupStore();
  const isMainDialogOpen = uiStore.openDialog({
    type: "group-member-moderation",
    id: groupId,
  });
  const D: GroupMemberModerationState = groupStore.groupMemberModeration;
  if (!isMainDialogOpen || groupId !== D.id) {
    clearGroupMemberModerationDialog();
  }
  const reopenInviteTab = inviteTab || (groupId === D.id && D.activeTab === "invites" ? D.activeInviteTab : "");
  D.id = groupId;
  D.openWithUserId = userId;
  D.loadInvitesOnOpen = Boolean(inviteTab);
  D.openWithHistoryUser = historyUser;
  if (D.activeTab === "invites") {
    D.activeTab = "members";
  }

  D.groupRef = {};
  D.auditLogTypes = [];
  const requestId = ++moderationOpenRequestId;
  queryRequest
    .fetch("group.dialog", { groupId })
    .then((args) => {
      if (requestId !== moderationOpenRequestId) {
        return;
      }
      if (reopenInviteTab && hasGroupPermission(args.ref, "group-invites-manage")) {
        D.activeTab = "invites";
        D.activeInviteTab = reopenInviteTab;
      }
      D.groupRef = args.ref;
      uiStore.setDialogCrumbLabel("group-member-moderation", D.id, crumbLabel(D.groupRef.name, D.id));
      if (hasGroupPermission(D.groupRef, "group-audit-view")) {
        groupRequest
          .getGroupAuditLogTypes({ groupId })
          .then((auditArgs) => {
            if (D.id !== auditArgs.params.groupId) {
              return;
            }
            D.auditLogTypes = auditArgs.json;
          })
          .catch(logError);
      }
    })
    .catch(logError);
  D.visible = true;
}

export async function loadGroupRolesDialogRoles(groupId: string) {
  const groupStore = useGroupStore();
  const D = groupStore.groupRolesDialog;
  D.loading = true;
  try {
    if (!canEditGroupRoles(D.groupRef)) {
      const args = await groupRequest.getGroup({ groupId, includeRoles: true });
      if (D.id !== args.params.groupId) {
        return;
      }
      D.groupRef = args.ref;
      setGroupRolesDialogRoles(args.ref.roles ?? []);
      await loadViewOnlyGroupPermissions(groupId);
      return;
    }
    const args = await groupRequest.getGroupRoles({ groupId });
    if (D.id !== args.params.groupId) {
      return;
    }
    setGroupRolesDialogRoles(args.json.map((role) => sanitizeEntityJson(role, ["name", "description"])));
  } finally {
    D.loading = false;
  }
}

function canEditGroupRoles(groupRef: Partial<VrcxGroup>) {
  return hasGroupPermission(groupRef, "group-roles-manage") || hasGroupPermission(groupRef, "group-default-role-manage");
}

function setGroupRolesDialogRoles(roles: GroupRoleEntry[]) {
  const groupStore = useGroupStore();
  const D = groupStore.groupRolesDialog;
  D.roles = [...roles].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

async function loadViewOnlyGroupPermissions(groupId: string) {
  const groupStore = useGroupStore();
  const D = groupStore.groupRolesDialog;
  const managedGroup = Array.from(groupStore.currentUserGroups.values()).find((group) => hasGroupPermission(group, "group-roles-manage"));
  if (managedGroup?.id) {
    try {
      const args = await groupRequest.getGroupPermissionList({ groupId: managedGroup.id });
      if (D.id !== groupId) {
        return;
      }
      D.permissions = args.json.map((permission) => ({ ...permission, allowedToAdd: false }));
      return;
    } catch (error) {
      console.error("Failed to load group permission list:", error);
    }
  }
  if (D.id !== groupId) {
    return;
  }
  const permissionNames = new Set<string>();
  for (const role of D.roles) {
    for (const permission of role.permissions ?? []) {
      permissionNames.add(permission);
    }
  }
  D.permissions = Array.from(permissionNames)
    .sort()
    .map((name) => ({ name, allowedToAdd: false }));
}

export function showGroupRolesDialog(groupId: string) {
  const uiStore = useUiStore();
  const groupStore = useGroupStore();
  uiStore.openDialog({
    type: "group-roles",
    id: groupId,
  });
  const D = groupStore.groupRolesDialog;
  if (D.id !== groupId) {
    D.roles = [];
    D.permissions = [];
    D.selectedRoleId = "";
  }
  D.id = groupId;
  D.groupRef = {};
  D.loading = true;
  queryRequest
    .fetch("group.dialog", { groupId, includeRoles: true })
    .then((args) => {
      if (D.id !== groupId) {
        return;
      }
      D.groupRef = args.ref;
      uiStore.setDialogCrumbLabel("group-roles", D.id, crumbLabel(D.groupRef.name, D.id));
      if (!canEditGroupRoles(D.groupRef)) {
        setGroupRolesDialogRoles(D.groupRef.roles ?? []);
        loadViewOnlyGroupPermissions(groupId)
          .finally(() => {
            D.loading = false;
          })
          .catch(logError);
        return;
      }
      loadGroupRolesDialogRoles(groupId).catch(logError);
      groupRequest
        .getGroupPermissionList({ groupId })
        .then((permissionArgs) => {
          if (D.id !== permissionArgs.params.groupId) {
            return;
          }
          D.permissions = permissionArgs.json;
        })
        .catch(logError);
    })
    .catch((error: unknown) => {
      D.loading = false;
      throw error;
    })
    .catch(logError);
  D.visible = true;
}

let groupCalendarLoadGeneration = 0;

export function getGroupDialogCalendar(groupId: string) {
  const groupStore = useGroupStore();
  const D = groupStore.groupDialog;
  const generation = ++groupCalendarLoadGeneration;
  void (async () => {
    const firstPage = await queryRequest.fetch("groupCalendar", { groupId });
    if (generation !== groupCalendarLoadGeneration || D.id !== firstPage.params.groupId) {
      return;
    }
    const events = [...(firstPage.json.results ?? [])];
    const seenIds = new Set(events.map((event) => event.id));
    const seenCursors = new Set<string>();
    let cursor = firstPage.json.nextCursor;
    for (let page = 0; page < 10 && cursor && !seenCursors.has(cursor); page++) {
      seenCursors.add(cursor);
      const nextPage = await groupRequest.getGroupCalendar(groupId, { nextCursor: cursor });
      if (generation !== groupCalendarLoadGeneration || D.id !== groupId) {
        return;
      }
      let added = 0;
      for (const event of nextPage.json.results ?? []) {
        if (!seenIds.has(event.id)) {
          seenIds.add(event.id);
          events.push(event);
          added += 1;
        }
      }
      if (added === 0) {
        break;
      }
      cursor = nextPage.json.nextCursor;
    }
    if (generation !== groupCalendarLoadGeneration || D.id !== groupId) {
      return;
    }
    D.calendar = events;
    for (const event of D.calendar) {
      Object.assign(event, groupStore.applyGroupEvent(event));

      queryRequest
        .fetch("groupCalendarEvent", {
          groupId,
          eventId: event.id,
        })
        .then((eventArgs) => {
          Object.assign(event, groupStore.applyGroupEvent(eventArgs.json));
        })
        .catch(logError);
    }
  })().catch(logError);
}

function loadGroupPostsAndCalendar(groupId: string) {
  useGroupStore().getAllGroupPosts({ groupId }).catch(logError);
  getGroupDialogCalendar(groupId);
}

export function getGroupDialogGroup(groupId: string, existingRef?: VrcxGroup) {
  const groupStore = useGroupStore();
  const instanceStore = useInstanceStore();
  const D = groupStore.groupDialog;
  D.isGetGroupDialogGroupLoading = false;

  const refPromise = existingRef
    ? Promise.resolve({ ref: existingRef, args: undefined })
    : queryRequest.fetch("group.dialog", { groupId, includeRoles: true }).then((args) => ({ ref: applyGroup(args.json), args }));

  return refPromise.then((result) => {
    const ref = result.ref;
    if (D.id === ref.id) {
      D.loading = false;
      D.ref = ref;
      D.inGroup = ref.membershipStatus === "member";
      D.memberRoles = [];
      for (const role of ref.roles ?? []) {
        if (D.ref.myMember && Array.isArray(D.ref.myMember.roleIds) && D.ref.myMember.roleIds.includes(role.id ?? "")) {
          D.memberRoles.push(role);
        }
      }
      if (!existingRef) {
        loadGroupPostsAndCalendar(groupId);
      }
      D.isGetGroupDialogGroupLoading = true;
      const canManageInstances = hasGroupPermission(ref, "group-instance-manage");
      const instancesPromise: Promise<(GroupDialogInstanceJson | GroupModerationInstanceJson)[]> = canManageInstances
        ? groupRequest.getGroupModerationInstances({ groupId }).then((res) => res.json as GroupModerationInstanceJson[])
        : groupRequest.getGroupInstances({ groupId }).then((res) => res.json.instances ?? []);
      instancesPromise
        .then((instances) => {
          if (groupStore.groupDialog.id === groupId) {
            instanceStore.applyGroupDialogInstances(instances);
          }
          for (const json of instances) {
            instanceStore.applyInstance(json);
            const worldId = json.world?.id ?? ("worldId" in json ? json.worldId : undefined);
            if (worldId) {
              queryRequest
                .fetch("world.dialog", {
                  worldId,
                })
                .then((worldArgs) => {
                  json.world = worldArgs.ref;
                })
                .catch(logError);
            }
          }
        })
        .catch(logError);
    }
    nextTick(() => (D.isGetGroupDialogGroupLoading = false)).catch(logError);
    return result.args ?? result;
  });
}
