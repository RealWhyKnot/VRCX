import { beforeEach, describe, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";

import type { SeenWithPerson, WhereSeenEntry } from "../../../../src/shared/utils/where-seen";

const mocks = vi.hoisted(() => ({
  getUserWhereSeen: vi.fn<(userId: string) => Promise<WhereSeenEntry[]>>(),
  getUserSeenWith: vi.fn<(userId: string, selfId: string) => Promise<SeenWithPerson[]>>(),
  showWorldDialog: vi.fn<(tag: string) => void>(),
  showUserDialog: vi.fn<(userId: unknown) => void>(),
  showGroupDialog: vi.fn<(groupId: string) => void>(),
  openInstanceLog: vi.fn<(filters: Record<string, string>) => void>(),
  showPreviousInstancesInfoDialog: vi.fn<(location: string) => void>(),
  logError: vi.fn<(error: unknown) => void>(),
  userDialog: { activeTab: "Info", lastActiveTab: "Info" },
}));

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string, values?: Record<string, unknown>) => (values ? `${key}:${JSON.stringify(values)}` : key) }) }));
vi.mock("@/services/database", () => ({ database: { getUserWhereSeen: mocks.getUserWhereSeen, getUserSeenWith: mocks.getUserSeenWith } }));
vi.mock("@/coordinators/world-coordinator", () => ({ showWorldDialog: mocks.showWorldDialog }));
vi.mock("@/coordinators/user-coordinator", () => ({ showUserDialog: mocks.showUserDialog }));
vi.mock("@/coordinators/group-dialog-coordinator", () => ({ showGroupDialog: mocks.showGroupDialog }));
vi.mock("@/coordinators/instance-log-coordinator", () => ({ openInstanceLog: mocks.openInstanceLog }));
vi.mock("@/coordinators/date-coordinator", () => ({ formatDateFilter: (value: string) => `date:${value}` }));
vi.mock("@/shared/utils/base/format", () => ({ timeAgo: (value: string) => `ago:${value}` }));
vi.mock("@/stores/instance", () => ({ useInstanceStore: () => ({ showPreviousInstancesInfoDialog: mocks.showPreviousInstancesInfoDialog }) }));
vi.mock("@/stores/notification/errors", () => ({ logError: mocks.logError }));
vi.mock("@/stores/user", () => ({ useUserStore: () => ({ currentUser: { id: "usr_me" }, userDialog: mocks.userDialog }) }));

import UserDialogWhereSeenTab from "../../../../src/components/dialogs/UserDialog/UserDialogWhereSeenTab.vue";
import { openWhereSeen } from "../../../../src/components/dialogs/UserDialog/composables/use-where-seen";

const stubs = { TooltipWrapper: { template: "<div><slot /></div>" } };

function entry(overrides: Partial<WhereSeenEntry>): WhereSeenEntry {
  return {
    kind: "sighted",
    location: "wrld_a:1",
    worldId: "wrld_a",
    firstAt: "2026-11-10T10:00:00.000Z",
    lastAt: "2026-11-10T10:00:00.000Z",
    times: 1,
    worldName: "Miami Beach",
    creatorId: "",
    creatorName: "",
    sources: [],
    mutuals: 0,
    ...overrides,
  };
}

const ENTRIES = [
  entry({ kind: "sighted", location: "wrld_a:1", worldName: "Miami Beach", creatorId: "grp_club", creatorName: "Beach Club", times: 3, mutuals: 2 }),
  entry({ kind: "visited", location: "wrld_b:2", worldId: "wrld_b", worldName: "Black Cat", creatorId: "usr_ann", creatorName: "Ann" }),
  entry({ kind: "hosted", location: "wrld_c:3", worldId: "wrld_c", worldName: "Rooftop", creatorId: "usr_x", creatorName: "X" }),
  entry({ kind: "friend_gps", location: "wrld_d", worldId: "wrld_d", worldName: "" }),
];

function open(userId = "usr_x", isActive = true) {
  return mount(UserDialogWhereSeenTab, { props: { userId, isActive }, global: { stubs } });
}

function worlds(wrapper: ReturnType<typeof open>): string[] {
  return wrapper.findAll('[data-testid="where-seen-world"]').map((cell) => cell.text());
}

describe("UserDialogWhereSeenTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.userDialog.activeTab = "Info";
    mocks.userDialog.lastActiveTab = "Info";
    mocks.getUserWhereSeen.mockResolvedValue(ENTRIES);
    mocks.getUserSeenWith.mockResolvedValue([{ userId: "usr_pal", displayName: "Pal", places: 4, lastAt: "" }]);
  });

  test("waits until the tab is shown, then loads once", async () => {
    const wrapper = open("usr_x", false);
    await flushPromises();
    expect(mocks.getUserWhereSeen).not.toHaveBeenCalled();
    await wrapper.setProps({ isActive: true });
    await flushPromises();
    await wrapper.setProps({ isActive: false });
    await wrapper.setProps({ isActive: true });
    await flushPromises();
    expect(mocks.getUserWhereSeen).toHaveBeenCalledTimes(1);
    expect(mocks.getUserSeenWith).toHaveBeenCalledWith("usr_x", "usr_me");
    expect(worlds(wrapper)).toEqual(["Miami Beach", "Black Cat", "Rooftop", "wrld_d"]);
    expect(wrapper.get('[data-testid="where-seen-kind-sighted"]').text()).toContain("1");
  });

  test("narrows by kind and by a host, and opens people seen with them", async () => {
    const wrapper = open();
    await flushPromises();
    await wrapper.get('[data-testid="where-seen-kind-visited"]').trigger("click");
    expect(worlds(wrapper)).toEqual(["Black Cat"]);
    await wrapper.get('[data-testid="where-seen-kind-all"]').trigger("click");
    expect(worlds(wrapper)).toHaveLength(4);
    const hosts = wrapper.findAll('[data-testid="where-seen-host"]');
    expect(hosts.map((host) => host.text())).toEqual(["Beach Club1", "Ann1"]);
    await hosts[0]?.trigger("click");
    expect(worlds(wrapper)).toEqual(["Miami Beach"]);
    expect(hosts[0]?.attributes("aria-pressed")).toBe("true");
    await hosts[0]?.trigger("click");
    expect(worlds(wrapper)).toHaveLength(4);
    await wrapper.get('[data-testid="where-seen-person"]').trigger("click");
    expect(mocks.showUserDialog).toHaveBeenCalledWith("usr_pal");
  });

  test("opens the world, its creator, the instance and the Instance Log from a row", async () => {
    const wrapper = open();
    await flushPromises();
    const rows = wrapper.findAll('[data-testid="where-seen-row"]');
    await rows[0]?.get('[data-testid="where-seen-world"]').trigger("click");
    expect(mocks.showWorldDialog).toHaveBeenCalledWith("wrld_a:1");
    await rows[0]?.get('[data-testid="where-seen-creator-link"]').trigger("click");
    expect(mocks.showGroupDialog).toHaveBeenCalledWith("grp_club");
    await rows[1]?.get('[data-testid="where-seen-creator-link"]').trigger("click");
    expect(mocks.showUserDialog).toHaveBeenCalledWith("usr_ann");
    await rows[0]?.get('[data-testid="where-seen-instance-info"]').trigger("click");
    expect(mocks.showPreviousInstancesInfoDialog).toHaveBeenCalledWith("wrld_a:1");
    await rows[0]?.get('[data-testid="where-seen-row-log"]').trigger("click");
    expect(mocks.openInstanceLog).toHaveBeenLastCalledWith({ participant: "usr_x", query: "wrld_a" });
    await rows[2]?.get('[data-testid="where-seen-row-log"]').trigger("click");
    expect(mocks.openInstanceLog).toHaveBeenLastCalledWith({ creator: "usr_x" });
    expect(rows[1]?.find('[data-testid="where-seen-row-log"]').exists()).toBe(false);
    expect(rows[3]?.find('[data-testid="where-seen-instance-info"]').exists()).toBe(false);
    expect(rows[0]?.text()).toContain('dialog.user.where_seen.times:{"count":3}');
    expect(rows[0]?.text()).toContain('dialog.user.where_seen.mutuals:{"count":2}');
    await wrapper.get('[data-testid="where-seen-instance-log"]').trigger("click");
    expect(mocks.openInstanceLog).toHaveBeenLastCalledWith({ participant: "usr_x" });
  });

  test("starts fresh for another user and reloads", async () => {
    const wrapper = open();
    await flushPromises();
    await wrapper.get('[data-testid="where-seen-kind-hosted"]').trigger("click");
    mocks.getUserWhereSeen.mockResolvedValue([]);
    mocks.getUserSeenWith.mockResolvedValue([]);
    await wrapper.setProps({ userId: "usr_y" });
    await flushPromises();
    expect(mocks.getUserWhereSeen).toHaveBeenLastCalledWith("usr_y");
    expect(wrapper.find('[data-testid="where-seen-list"]').exists()).toBe(false);
    expect(wrapper.get('[data-testid="where-seen-empty"]').text()).toBe("dialog.user.where_seen.empty");
    expect(wrapper.find('[data-testid="where-seen-insights"]').exists()).toBe(false);
  });

  test("opens on the asked kind from the profile summary", async () => {
    openWhereSeen("hosted");
    expect(mocks.userDialog.activeTab).toBe("seen");
    expect(mocks.userDialog.lastActiveTab).toBe("seen");
    const wrapper = open();
    await flushPromises();
    expect(worlds(wrapper)).toEqual(["Rooftop"]);
  });

  test("shows a long history a page at a time", async () => {
    mocks.getUserWhereSeen.mockResolvedValue(
      Array.from({ length: 250 }, (_, position) => entry({ location: `wrld_a:${String(position)}`, worldName: `World ${String(position)}` }))
    );
    const wrapper = open();
    await flushPromises();
    expect(worlds(wrapper)).toHaveLength(100);
    await wrapper.get('[data-testid="where-seen-more"]').trigger("click");
    expect(worlds(wrapper)).toHaveLength(200);
    await wrapper.get('[data-testid="where-seen-more"]').trigger("click");
    expect(worlds(wrapper)).toHaveLength(250);
    expect(wrapper.find('[data-testid="where-seen-more"]').exists()).toBe(false);
  });

  test("logs a failed load and tries again next time the tab opens", async () => {
    mocks.getUserWhereSeen.mockRejectedValueOnce(new Error("locked"));
    const wrapper = open();
    await flushPromises();
    expect(mocks.logError).toHaveBeenCalledTimes(1);
    await wrapper.setProps({ isActive: false });
    await wrapper.setProps({ isActive: true });
    await flushPromises();
    expect(mocks.getUserWhereSeen).toHaveBeenCalledTimes(2);
    expect(worlds(wrapper)).toHaveLength(4);
  });
});
