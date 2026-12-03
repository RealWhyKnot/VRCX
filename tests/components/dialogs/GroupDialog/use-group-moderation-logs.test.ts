import { reactive, ref } from "vue";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { GroupMemberRecord } from "../../../../src/coordinators/group-coordinator";
import type { GroupMemberModerationTable } from "../../../../src/stores/group-types";
import type { ModerationRow, ModerationTables } from "../../../../src/components/dialogs/GroupDialog/group-moderation-types";

vi.mock("vue-sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("vue-i18n", async () => {
  const vue = await import("vue");
  return {
    useI18n: () => ({
      t: (key: string) => key,
      locale: vue.ref("en"),
    }),
    createI18n: () => ({
      global: { t: (key: string) => key, locale: vue.ref("en") },
      install: vi.fn(),
    }),
  };
});
vi.mock("../../../../src/plugins/router", async () => {
  const vue = await import("vue");

  const { ref: vRef } = vue;
  return {
    router: {
      beforeEach: vi.fn(),
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: vRef({ path: "/", name: "", meta: {} }),
      isReady: vi.fn().mockResolvedValue(true),
    },
    initRouter: vi.fn(),
  };
});
vi.mock("vue-router", async (importOriginal) => {
  const vue = await import("vue");

  const actual = await importOriginal<Record<string, unknown>>();
  const { ref: vRef } = vue;
  return {
    ...actual,
    useRouter: vi.fn(() => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: vRef({ path: "/", name: "", meta: {} }),
    })),
  };
});
vi.mock("../../../../src/plugins/interop-api", () => ({ initInteropApi: vi.fn() }));
vi.mock("../../../../src/services/database", () => ({
  database: new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === "__esModule") return false;
        return vi.fn().mockResolvedValue(null);
      },
    }
  ),
}));
vi.mock("../../../../src/services/config", () => ({
  configRepository: {
    init: vi.fn(),
    getString: vi.fn((_k: string, d?: string) => d ?? "{}"),
    setString: vi.fn(),
    getBool: vi.fn((_k: string, isDefault?: boolean) => isDefault ?? false),
    setBool: vi.fn(),
    getInt: vi.fn((_k: string, d?: number) => d ?? 0),
    setInt: vi.fn(),
    getFloat: vi.fn((_k: string, d?: number) => d ?? 0),
    setFloat: vi.fn(),
    getObject: vi.fn().mockReturnValue(null),
    setObject: vi.fn(),
    getArray: vi.fn().mockReturnValue([]),
    setArray: vi.fn(),
    remove: vi.fn(),
  },
}));
vi.mock("../../../../src/services/json-storage", () => ({ VrcxJsonStorage: vi.fn() }));
vi.mock("../../../../src/services/watch-state", () => ({
  watchState: { isLoggedIn: false },
}));
vi.mock("../../../../src/services/request", () => ({
  request: vi.fn().mockResolvedValue({ json: {} }),
  processBulk: vi.fn(),
  buildRequestInit: vi.fn(),
  parseResponse: vi.fn(),
  shouldIgnoreError: vi.fn(),
  $throw: vi.fn(),
  failedGetRequests: new Map(),
}));
vi.mock("../../../../src/api/group", () => ({
  groupRequest: {},
}));
vi.mock("../../../../src/api/user", () => ({
  userRequest: {},
}));
vi.mock("../../../../src/api/query-request", () => ({
  queryRequest: {
    fetch: vi.fn(),
  },
}));
vi.mock("worker-timers", () => ({
  get setTimeout() {
    return globalThis.setTimeout;
  },
  get clearTimeout() {
    return globalThis.clearTimeout;
  },
}));

import { useGroupModerationData } from "../../../../src/components/dialogs/GroupDialog/use-group-moderation-data";

function createTables(): ModerationTables {
  return {
    members: reactive<GroupMemberModerationTable<ModerationRow>>({ data: [], pageSize: 15, pageIndex: 0 }),
    bans: reactive<GroupMemberModerationTable<ModerationRow>>({
      data: [],
      filters: [{ prop: ["$displayName"], value: "" }],
      pageSize: 15,
      pageIndex: 0,
    }),
    invites: reactive<GroupMemberModerationTable<ModerationRow>>({ data: [], pageSize: 15, pageIndex: 0 }),
    joinRequests: reactive<GroupMemberModerationTable<ModerationRow>>({ data: [], pageSize: 15, pageIndex: 0 }),
    blocked: reactive<GroupMemberModerationTable<ModerationRow>>({ data: [], pageSize: 15, pageIndex: 0 }),
    logs: reactive<ModerationTables["logs"]>({
      data: [],
      filters: [{ prop: ["description"], value: "" }],
      eventTypes: [],
      startDate: "",
      endDate: "",
      targetIds: [],
      targetDisplayName: "",
      actorIds: [],
      actorDisplayName: "",
      requestId: 0,
      pageSize: 15,
      pageIndex: 0,
    }),
  };
}

function createDeps() {
  const tables = createTables();
  return {
    groupMemberModeration: ref({
      id: "grp_test",
      visible: true,
      groupRef: { memberCount: 10, roles: [] },
    }),
    currentUser: ref({ id: "usr_self" }),
    applyGroupMember: vi.fn((json: GroupMemberRecord) => json),
    handleGroupMember: vi.fn(),
    tables,
    selection: {
      selectedUsers: {},
      setSelectedUsers: vi.fn(),
    },
    groupRequest: {
      getGroupBans: vi.fn(),
      getGroupLogs: vi.fn(),
      getGroupInvites: vi.fn(),
      getGroupJoinRequests: vi.fn(),
      getGroupMember: vi.fn(),
      getGroupMembers: vi.fn(),
      getGroupMembersSearch: vi.fn(),
    },
  };
}

describe("useGroupModerationData getAllGroupLogs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("populates logs table and deduplicates", async () => {
    const deps = createDeps();
    const logs = [
      { id: "log_1", description: "event 1" },
      { id: "log_2", description: "event 2" },
      { id: "log_1", description: "event 1 dup" },
    ];
    deps.groupRequest.getGroupLogs.mockResolvedValue({
      json: { results: logs, hasNext: false },
      params: { groupId: "grp_test" },
    });

    const { getAllGroupLogs } = useGroupModerationData(deps);
    await getAllGroupLogs("grp_test");

    expect(deps.tables.logs.data).toHaveLength(2);
  });

  test("passes eventTypes filter when set in tables.logs", async () => {
    const deps = createDeps();
    deps.groupRequest.getGroupLogs.mockResolvedValue({
      json: { results: [], hasNext: false },
      params: { groupId: "grp_test" },
    });

    deps.tables.logs.eventTypes = ["group.member.ban", "group.member.kick"];
    const { getAllGroupLogs } = useGroupModerationData(deps);
    await getAllGroupLogs("grp_test");

    expect(deps.groupRequest.getGroupLogs).toHaveBeenCalledWith(
      expect.objectContaining({
        eventTypes: ["group.member.ban", "group.member.kick"],
      })
    );
  });

  test("passes date range, targetIds and actorIds only when set", async () => {
    const deps = createDeps();
    const recordedCalls: Record<string, unknown>[] = [];
    deps.groupRequest.getGroupLogs.mockImplementation((params: Record<string, unknown>) => {
      recordedCalls.push({ ...params });
      return Promise.resolve({
        json: { results: [], hasNext: false },
        params: { groupId: "grp_test" },
      });
    });

    const { getAllGroupLogs } = useGroupModerationData(deps);
    await getAllGroupLogs("grp_test");
    expect(Object.keys(recordedCalls[0] ?? {}).sort()).toEqual(["groupId", "n", "offset"]);

    Object.assign(deps.tables.logs, {
      startDate: "2026-01-01T00:00:00.000Z",
      endDate: "2026-01-31T23:59:59.999Z",
      targetIds: ["usr_1"],
      actorIds: ["usr_2"],
    });
    await getAllGroupLogs("grp_test");
    expect(recordedCalls[1]).toEqual(
      expect.objectContaining({
        startDate: "2026-01-01T00:00:00.000Z",
        endDate: "2026-01-31T23:59:59.999Z",
        targetIds: ["usr_1"],
        actorIds: ["usr_2"],
      })
    );
  });

  test("a newer load wins over an older one that finishes later, even from a remounted dialog", async () => {
    const deps = createDeps();
    let resolveOld!: (value: unknown) => void;
    deps.groupRequest.getGroupLogs.mockReturnValueOnce(new Promise((resolve) => (resolveOld = resolve))).mockResolvedValueOnce({
      json: { results: [{ id: "log_new" }], hasNext: false },
      params: { groupId: "grp_test" },
    });

    const oldLoad = useGroupModerationData(deps).getAllGroupLogs("grp_test");
    const { getAllGroupLogs, isGroupMembersLoading } = useGroupModerationData(deps);
    deps.tables.logs.targetIds = ["usr_1"];
    await getAllGroupLogs("grp_test");
    resolveOld({ json: { results: [{ id: "log_old" }], hasNext: false }, params: { groupId: "grp_test" } });
    await oldLoad;

    expect(deps.tables.logs.data.map((l) => l.id)).toEqual(["log_new"]);
    expect(isGroupMembersLoading.value).toBe(false);
  });

  test("a load invalidated by the dialog being cleared leaves the table alone", async () => {
    const deps = createDeps();
    let resolveOld!: (value: unknown) => void;
    deps.groupRequest.getGroupLogs.mockReturnValueOnce(new Promise((resolve) => (resolveOld = resolve)));

    const { getAllGroupLogs, isGroupMembersLoading } = useGroupModerationData(deps);
    const oldLoad = getAllGroupLogs("grp_test");
    deps.tables.logs.requestId++;
    resolveOld({ json: { results: [{ id: "log_old" }], hasNext: true }, params: { groupId: "grp_test" } });
    await oldLoad;

    expect(deps.groupRequest.getGroupLogs).toHaveBeenCalledTimes(1);
    expect(deps.tables.logs.data).toEqual([]);
    expect(isGroupMembersLoading.value).toBe(false);
  });

  test("a replaced load that fails shows no error toast", async () => {
    const { toast } = await import("vue-sonner");
    const deps = createDeps();
    let rejectOld!: (err: Error) => void;
    deps.groupRequest.getGroupLogs
      .mockReturnValueOnce(new Promise((_, reject) => (rejectOld = reject)))
      .mockResolvedValueOnce({ json: { results: [], hasNext: false }, params: { groupId: "grp_test" } });

    const { getAllGroupLogs } = useGroupModerationData(deps);
    const oldLoad = getAllGroupLogs("grp_test");
    await getAllGroupLogs("grp_test");
    rejectOld(new Error("Network error"));
    await oldLoad;

    expect(toast.error).not.toHaveBeenCalled();
  });

  test("stops without touching the table when the group changes mid-load", async () => {
    const deps = createDeps();
    deps.groupRequest.getGroupLogs.mockImplementation((params: { groupId: string }) => {
      deps.groupMemberModeration.value.id = "grp_other";
      const rows: unknown[] = [{ id: "log_other_group" }];
      Object.assign(deps.tables.logs, { data: rows });
      return Promise.resolve({ json: { results: [{ id: "log_old" }], hasNext: true }, params });
    });

    const { getAllGroupLogs } = useGroupModerationData(deps);
    await getAllGroupLogs("grp_test");

    expect(deps.groupRequest.getGroupLogs).toHaveBeenCalledTimes(1);
    expect(deps.tables.logs.data.map((l) => l.id)).toEqual(["log_other_group"]);
  });
});
