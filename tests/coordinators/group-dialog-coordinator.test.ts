import { beforeEach, describe, expect, test, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";

const mocks = vi.hoisted(() => {
  type MockGroupMemberModeration = {
    id: string;
    activeTab: string;
    activeInviteTab: string;
    loadInvitesOnOpen: boolean;
    openWithHistoryUser: { id: string; displayName: string } | null;
    groupRef: { id?: string; name?: string; myMember?: { permissions?: string[] } };
    tables: {
      members: Record<string, unknown>;
      bans: Record<string, unknown>;
      invites: Record<string, unknown>;
      joinRequests: Record<string, unknown>;
      blocked: Record<string, unknown>;
      logs: Record<string, unknown>;
    };
  };
  type MockGroupDialog = {
    id: string;
  };
  const createTables = () => ({
    members: {},
    bans: {},
    invites: {},
    joinRequests: {},
    blocked: {},
    logs: {},
  });
  const groupMemberModeration: MockGroupMemberModeration = {
    id: "grp_a",
    activeTab: "invites",
    activeInviteTab: "sent",
    loadInvitesOnOpen: false,
    openWithHistoryUser: null,
    groupRef: {},
    tables: createTables(),
  };
  const groupDialog: MockGroupDialog = { id: "grp_a" };
  return {
    createTables,
    groupStore: {
      groupMemberModeration,
      groupDialog,
      getAllGroupPosts: vi.fn<(...args: unknown[]) => Promise<void>>(() => Promise.resolve()),
    },
    uiStore: {
      openDialog: vi.fn<(...args: unknown[]) => boolean>(() => true),
      setDialogCrumbLabel: vi.fn<(...args: unknown[]) => void>(),
    },
    instanceStore: {
      applyGroupDialogInstances: vi.fn<(...args: unknown[]) => void>(),
      applyInstance: vi.fn<(...args: unknown[]) => void>(),
    },
    getGroupInstances: vi.fn<(params: { groupId: string }) => Promise<unknown>>(),
    getGroupModerationInstances: vi.fn<(params: { groupId: string }) => Promise<unknown>>(),
    fetchGroup: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  };
});

vi.mock("../../src/stores/group", () => ({ useGroupStore: () => mocks.groupStore }));
vi.mock("../../src/stores/ui", () => ({ useUiStore: () => mocks.uiStore }));
vi.mock("../../src/stores/instance", () => ({ useInstanceStore: () => mocks.instanceStore }));
vi.mock("../../src/api/query-request", () => ({
  queryRequest: { fetch: (...args: unknown[]) => mocks.fetchGroup(...args) },
}));
vi.mock("../../src/api/group", () => ({
  groupRequest: {
    getGroupAuditLogTypes: vi.fn(() => new Promise(() => undefined)),
    getGroupInstances: (params: { groupId: string }) => mocks.getGroupInstances(params),
    getGroupModerationInstances: (params: { groupId: string }) => mocks.getGroupModerationInstances(params),
  },
}));
vi.mock("../../src/services/database", () => ({ database: {} }));
vi.mock("../../src/services/config", () => ({ configRepository: {} }));
vi.mock("../../src/plugins/i18n", () => ({ i18n: { global: { t: (k: string) => k } } }));
vi.mock("../../src/coordinators/group-coordinator", () => ({
  applyGroup: vi.fn((json: unknown) => json),
  logError: vi.fn(),
}));

import { getGroupDialogGroup, showGroupMemberModerationDialog } from "../../src/coordinators/group-dialog-coordinator";

const groupRef = (id: string, permissions: string[]) => ({ ref: { id, name: id, myMember: { permissions } } });

describe("showGroupMemberModerationDialog", () => {
  beforeEach(() => {
    mocks.groupStore.groupMemberModeration = {
      id: "grp_a",
      activeTab: "invites",
      activeInviteTab: "sent",
      loadInvitesOnOpen: false,
      openWithHistoryUser: null,
      groupRef: {},
      tables: mocks.createTables(),
    };
  });

  test("opens the requested invite sub-tab when the user can manage invites", async () => {
    mocks.fetchGroup.mockResolvedValue(groupRef("grp_a", ["group-invites-manage"]));
    showGroupMemberModerationDialog("grp_a", "", "join");
    await flushPromises();

    expect(mocks.groupStore.groupMemberModeration).toMatchObject({
      activeTab: "invites",
      activeInviteTab: "join",
      loadInvitesOnOpen: true,
    });
  });

  test("stays on members without invite permission", async () => {
    mocks.fetchGroup.mockResolvedValue(groupRef("grp_a", []));
    showGroupMemberModerationDialog("grp_a", "", "join");
    await flushPromises();

    expect(mocks.groupStore.groupMemberModeration).toMatchObject({ activeTab: "members", activeInviteTab: "sent" });
  });

  test("reopening the same group without a tab (breadcrumb Back) returns to its invite sub-tab", async () => {
    mocks.fetchGroup.mockResolvedValue(groupRef("grp_a", ["group-invites-manage"]));
    showGroupMemberModerationDialog("grp_a");
    await flushPromises();

    expect(mocks.groupStore.groupMemberModeration).toMatchObject({
      activeTab: "invites",
      activeInviteTab: "sent",
      loadInvitesOnOpen: false,
    });
  });

  test("passes the history user to the dialog and a plain open resets it", () => {
    mocks.fetchGroup.mockReturnValue(new Promise(() => undefined));
    const historyUser = { id: "usr_1", displayName: "Bob" };
    showGroupMemberModerationDialog("grp_a", "", "", historyUser);
    expect(mocks.groupStore.groupMemberModeration.openWithHistoryUser).toBe(historyUser);

    showGroupMemberModerationDialog("grp_a");
    expect(mocks.groupStore.groupMemberModeration.openWithHistoryUser).toBeNull();
  });

  test("opening another group resets the log filters and invalidates a running logs load", () => {
    mocks.fetchGroup.mockReturnValue(new Promise(() => undefined));
    const tables = mocks.groupStore.groupMemberModeration.tables;
    const joinRequests = tables.joinRequests;
    const blocked = tables.blocked;
    const logs = tables.logs;
    Object.assign(joinRequests, { data: [{ id: "req_a" }], pageIndex: 2 });
    Object.assign(blocked, { data: [{ id: "blk_a" }], pageIndex: 1 });
    Object.assign(logs, {
      eventTypes: ["group.member.ban"],
      startDate: "2026-01-01T00:00:00.000Z",
      endDate: "2026-01-31T23:59:59.999Z",
      targetIds: ["usr_1"],
      targetDisplayName: "Bob",
      actorIds: ["usr_2"],
      actorDisplayName: "Mod",
      requestId: 3,
    });

    showGroupMemberModerationDialog("grp_b");

    expect(logs).toMatchObject({
      eventTypes: [],
      startDate: "",
      endDate: "",
      targetIds: [],
      targetDisplayName: "",
      actorIds: [],
      actorDisplayName: "",
      requestId: 4,
    });
    expect(joinRequests).toMatchObject({ data: [], pageIndex: 0 });
    expect(blocked).toMatchObject({ data: [], pageIndex: 0 });
  });

  test("ignores a group fetch that finishes after another group was opened", async () => {
    let resolveA!: (value: unknown) => void;
    mocks.fetchGroup.mockReturnValueOnce(new Promise((resolve) => (resolveA = resolve))).mockResolvedValueOnce(groupRef("grp_b", []));
    showGroupMemberModerationDialog("grp_a", "", "join");
    showGroupMemberModerationDialog("grp_b");
    await flushPromises();
    resolveA(groupRef("grp_a", ["group-invites-manage"]));
    await flushPromises();

    expect(mocks.groupStore.groupMemberModeration).toMatchObject({ id: "grp_b", activeTab: "members" });
    expect(mocks.groupStore.groupMemberModeration.groupRef.id).toBe("grp_b");
  });

  test("ignores an older fetch when the same group is opened again without a tab", async () => {
    let resolveFirst!: (value: unknown) => void;
    mocks.fetchGroup.mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve))).mockReturnValueOnce(new Promise(() => undefined));
    showGroupMemberModerationDialog("grp_a", "", "join");
    showGroupMemberModerationDialog("grp_a");
    resolveFirst(groupRef("grp_a", ["group-invites-manage"]));
    await flushPromises();

    expect(mocks.groupStore.groupMemberModeration).toMatchObject({ activeTab: "members", activeInviteTab: "sent" });
  });
});

describe("getGroupDialogGroup", () => {
  const instance = { location: "wrld_a:1~group(grp_a)", instanceId: "1", world: { id: "wrld_a" } };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchGroup.mockReturnValue(new Promise(() => undefined));
    mocks.groupStore.groupDialog = { id: "grp_a" };
    mocks.groupStore.getAllGroupPosts = vi.fn(() => Promise.resolve());
    const resolveWith =
      (json: unknown) =>
      ({ groupId }: { groupId: string }) =>
        Promise.resolve({ json, params: { groupId } });
    mocks.getGroupModerationInstances.mockImplementation(resolveWith([instance]));
    mocks.getGroupInstances.mockImplementation(resolveWith({ instances: [instance] }));
  });

  const open = (permissions: string[]) => {
    mocks.fetchGroup.mockResolvedValue({ json: { id: "grp_a", roles: [], myMember: { permissions } } });
    return getGroupDialogGroup("grp_a");
  };

  test("loads instances from the moderation endpoint with group-instance-manage", async () => {
    await open(["group-instance-manage"]);
    await flushPromises();

    expect(mocks.getGroupModerationInstances).toHaveBeenCalledWith({ groupId: "grp_a" });
    expect(mocks.getGroupInstances).not.toHaveBeenCalled();
    expect(mocks.instanceStore.applyGroupDialogInstances).toHaveBeenCalledWith([instance]);
  });

  test("falls back to the user endpoint without the permission", async () => {
    await open([]);
    await flushPromises();

    expect(mocks.getGroupInstances).toHaveBeenCalledWith({ groupId: "grp_a" });
    expect(mocks.getGroupModerationInstances).not.toHaveBeenCalled();
    expect(mocks.instanceStore.applyGroupDialogInstances).toHaveBeenCalledWith([instance]);
  });

  test("handles moderation instances without a nested world object", async () => {
    const noWorldInstance = { location: "wrld_b:1~group(grp_a)", instanceId: "1", worldId: "wrld_b" };
    mocks.getGroupModerationInstances.mockResolvedValue({ json: [noWorldInstance], params: { groupId: "grp_a" } });
    mocks.fetchGroup.mockImplementation((type: unknown) => {
      if (type === "world.dialog") {
        return Promise.resolve({ ref: { id: "wrld_b", name: "World B" } });
      }
      return Promise.resolve({ json: { id: "grp_a", roles: [], myMember: { permissions: ["group-instance-manage"] } } });
    });

    await getGroupDialogGroup("grp_a");
    await flushPromises();

    expect(mocks.fetchGroup).toHaveBeenCalledWith("world.dialog", { worldId: "wrld_b" });
    expect(mocks.instanceStore.applyInstance).toHaveBeenCalledWith(noWorldInstance);
  });
});
