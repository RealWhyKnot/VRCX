import { describe, expect, test, vi } from "vitest";
import { flushPromises, shallowMount } from "@vue/test-utils";
import { ref } from "vue";

const mocks = vi.hoisted(() => {
  const groupDialog: { value: Record<string, unknown> } = { value: {} };
  const groupMemberModeration: { value: Record<string, unknown> } = { value: {} };
  return {
    groupStore: {
      groupDialog,
      groupMemberModeration,
    },
    getAllGroupInvitesAndJoinRequests: vi.fn<(...args: unknown[]) => Promise<void>>(() => Promise.resolve()),
    getAllGroupLogs: vi.fn<(...args: unknown[]) => Promise<void>>(() => Promise.resolve()),
  };
});

vi.mock("pinia", async (i) => ({ ...(await i<Record<string, unknown>>()), storeToRefs: (s: unknown) => s }));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (k: string) => k }) }));
vi.mock("../../../../src/stores/settings/appearance", () => ({
  useAppearanceSettingsStore: () => ({ randomUserColours: ref(false), tablePageSizes: [10] }),
}));
vi.mock("../../../../src/stores/gallery", () => ({ useGalleryStore: () => ({ showFullscreenImageDialog: vi.fn() }) }));
vi.mock("../../../../src/stores/group", () => ({ useGroupStore: () => mocks.groupStore }));
vi.mock("../../../../src/stores/user", () => ({ useUserStore: () => ({ currentUser: ref({}) }) }));
vi.mock("../../../../src/coordinators/group-coordinator", () => ({
  applyGroupMember: vi.fn(),
  handleGroupMember: vi.fn(),
}));
vi.mock("../../../../src/coordinators/group-membership-coordinator", () => ({
  handleGroupMemberProps: vi.fn(),
}));
vi.mock("../../../../src/coordinators/user-coordinator", () => ({ showUserDialog: vi.fn() }));
vi.mock("../../../../src/composables/use-user-display", () => ({ useUserDisplay: () => ({}) }));
vi.mock("../../../../src/api/group", () => ({ groupRequest: {} }));
vi.mock("../../../../src/components/dialogs/GroupDialog/use-group-batch-operations", () => ({
  useGroupBatchOperations: () => ({}),
}));
vi.mock("../../../../src/components/dialogs/GroupDialog/use-group-moderation-selection", () => ({
  useGroupModerationSelection: () => ({}),
}));
vi.mock("../../../../src/components/dialogs/GroupDialog/use-group-moderation-data", () => ({
  useGroupModerationData: () => ({
    addGroupMemberToSelection: vi.fn(() => Promise.resolve()),
    getAllGroupInvitesAndJoinRequests: mocks.getAllGroupInvitesAndJoinRequests,
    getAllGroupLogs: mocks.getAllGroupLogs,
  }),
}));

import GroupMemberModerationDialog from "../../../../src/components/dialogs/GroupDialog/GroupMemberModerationDialog.vue";
import GroupModerationMembersTab from "../../../../src/components/dialogs/GroupDialog/GroupModerationMembersTab.vue";

type ModerationDialogRef = {
  id: string;
  activeTab: string;
  loadInvitesOnOpen: boolean;
  openWithHistoryUser: { id: string; displayName: string } | null;
  groupRef: Record<string, unknown>;
  tables: {
    members: Record<string, unknown>;
    bans: Record<string, unknown>;
    invites: Record<string, unknown>;
    logs: {
      eventTypes: string[];
      startDate: string;
      endDate: string;
      targetIds: string[];
      targetDisplayName: string;
      actorIds: string[];
      actorDisplayName: string;
    };
  };
  selectedUsers: Record<string, unknown>;
};

function mountDialog() {
  mocks.groupStore.groupDialog = ref({});
  const dialogRef = ref<ModerationDialogRef>({
    id: "grp_a",
    activeTab: "members",
    loadInvitesOnOpen: false,
    openWithHistoryUser: null,
    groupRef: {},
    tables: {
      members: {},
      bans: {},
      invites: {},
      logs: {
        eventTypes: [],
        startDate: "",
        endDate: "",
        targetIds: [],
        targetDisplayName: "",
        actorIds: ["usr_2"],
        actorDisplayName: "Mod",
      },
    },
    selectedUsers: {},
  });
  mocks.groupStore.groupMemberModeration = dialogRef;
  const wrapper = shallowMount(GroupMemberModerationDialog, {
    global: {
      stubs: {
        TabsUnderline: {
          template: '<div><slot name="members" /><slot name="logs" /></div>',
        },
      },
    },
  });
  return { wrapper, D: dialogRef };
}

describe("GroupMemberModerationDialog.vue", () => {
  test("loads invites once when an explicit invite open arrives on the invites tab", async () => {
    const { D } = mountDialog();

    D.value.groupRef = { id: "grp_a" };
    await flushPromises();
    expect(mocks.getAllGroupInvitesAndJoinRequests).not.toHaveBeenCalled();

    D.value.loadInvitesOnOpen = true;
    D.value.activeTab = "invites";
    D.value.groupRef = { id: "grp_a" };
    await flushPromises();
    expect(mocks.getAllGroupInvitesAndJoinRequests).toHaveBeenCalledWith("grp_a");
    expect(D.value.loadInvitesOnOpen).toBe(false);

    D.value.groupRef = { id: "grp_a" };
    await flushPromises();
    expect(mocks.getAllGroupInvitesAndJoinRequests).toHaveBeenCalledTimes(1);
  });

  test("show-history switches to logs filtered by the user only", async () => {
    const { wrapper, D } = mountDialog();

    wrapper.findComponent(GroupModerationMembersTab).vm.$emit("show-history", "usr_1", "Bob");
    await flushPromises();

    expect(D.value.activeTab).toBe("logs");
    expect(D.value.tables.logs.targetDisplayName).toBe("Bob");
    expect(D.value.tables.logs.targetIds).toEqual(["usr_1"]);
    expect(D.value.tables.logs.actorIds).toEqual([]);
    expect(D.value.tables.logs.actorDisplayName).toBe("");
    expect(mocks.getAllGroupLogs).toHaveBeenCalledWith("grp_a");
  });

  test("opens logs filtered by the history user once the group with audit-view arrives", async () => {
    mocks.getAllGroupLogs.mockClear();
    const { D } = mountDialog();
    D.value.openWithHistoryUser = { id: "usr_1", displayName: "Bob" };

    D.value.groupRef = {};
    await flushPromises();
    expect(mocks.getAllGroupLogs).not.toHaveBeenCalled();
    expect(D.value.openWithHistoryUser).toEqual({ id: "usr_1", displayName: "Bob" });

    D.value.groupRef = { id: "grp_a", myMember: { permissions: ["group-audit-view"] } };
    await flushPromises();
    expect(D.value.activeTab).toBe("logs");
    expect(D.value.tables.logs.targetIds).toEqual(["usr_1"]);
    expect(D.value.tables.logs.targetDisplayName).toBe("Bob");
    expect(mocks.getAllGroupLogs).toHaveBeenCalledWith("grp_a");
    expect(D.value.openWithHistoryUser).toBeNull();
  });

  test("drops the history user without loading logs when audit-view is missing", async () => {
    mocks.getAllGroupLogs.mockClear();
    const { D } = mountDialog();
    D.value.openWithHistoryUser = { id: "usr_1", displayName: "Bob" };

    D.value.groupRef = { id: "grp_a", myMember: { permissions: [] } };
    await flushPromises();
    expect(D.value.activeTab).toBe("members");
    expect(mocks.getAllGroupLogs).not.toHaveBeenCalled();
    expect(D.value.openWithHistoryUser).toBeNull();
  });
});
