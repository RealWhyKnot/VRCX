import { beforeEach, describe, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, h } from "vue";
import { TooltipProvider } from "reka-ui";

import type { WhereSeenEntry } from "../../../../src/shared/utils/where-seen";

const mocks = vi.hoisted(() => ({
  getUserWhereSeen: vi.fn<(userId: string) => Promise<WhereSeenEntry[]>>(),
  showWorldDialog: vi.fn<(tag: string) => void>(),
  showUserDialog: vi.fn<(userId: unknown) => void>(),
  showGroupDialog: vi.fn<(groupId: string) => void>(),
  showPreviousInstancesInfoDialog: vi.fn<(location: string) => void>(),
  logError: vi.fn<(error: unknown) => void>(),
  userDialog: { activeTab: "Info", lastActiveTab: "Info" },
  translate: (key: string, values?: Record<string, unknown>) => (values ? `${key}:${JSON.stringify(values)}` : key),
}));

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: mocks.translate }) }));
vi.mock("@/plugins/i18n", () => ({ i18n: { global: { t: mocks.translate } } }));
vi.mock("../../../../src/plugins/i18n", () => ({ i18n: { global: { t: mocks.translate } } }));
vi.mock("@/services/database", () => ({ database: { getUserWhereSeen: mocks.getUserWhereSeen } }));
vi.mock("@/coordinators/world-coordinator", () => ({ showWorldDialog: mocks.showWorldDialog }));
vi.mock("@/coordinators/user-coordinator", () => ({ showUserDialog: mocks.showUserDialog }));
vi.mock("@/coordinators/group-dialog-coordinator", () => ({ showGroupDialog: mocks.showGroupDialog }));
vi.mock("@/coordinators/date-coordinator", () => ({ formatDateFilter: (value: string) => `date:${value}` }));
vi.mock("../../../../src/coordinators/date-coordinator", () => ({ formatDateFilter: (value: string) => `date:${value}` }));
vi.mock("@/stores/instance", () => ({ useInstanceStore: () => ({ showPreviousInstancesInfoDialog: mocks.showPreviousInstancesInfoDialog }) }));
vi.mock("@/stores/notification/errors", () => ({ logError: mocks.logError }));
vi.mock("@/stores/user", () => ({ useUserStore: () => ({ currentUser: { id: "usr_me" }, userDialog: mocks.userDialog }) }));
vi.mock("@/stores/settings/appearance", () => ({ useAppearanceSettingsStore: () => ({ tablePageSizes: [10, 25, 50], tablePageSize: 25 }) }));

import UserDialogInstancesTab from "../../../../src/components/dialogs/UserDialog/UserDialogInstancesTab.vue";
import { openWhereSeen } from "../../../../src/components/dialogs/UserDialog/composables/use-where-seen";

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
    friends: [],
    hasDetails: false,
    ...overrides,
  };
}

const FRIENDS = [
  { userId: "usr_f1", displayName: "Alice" },
  { userId: "usr_f2", displayName: "Bob" },
  { userId: "usr_f3", displayName: "Cora" },
];

const ENTRIES = [
  entry({
    kind: "sighted",
    location: "wrld_a:1",
    lastAt: "2026-11-12T10:00:00.000Z",
    creatorId: "grp_club",
    creatorName: "Beach Club",
    times: 3,
    friends: FRIENDS,
  }),
  entry({
    kind: "visited",
    location: "wrld_b:2",
    worldId: "wrld_b",
    worldName: "Black Cat",
    lastAt: "2026-11-11T10:00:00.000Z",
    creatorId: "usr_ann",
    creatorName: "Ann",
    hasDetails: true,
  }),
  entry({ kind: "hosted", location: "wrld_c:3", worldId: "wrld_c", worldName: "Rooftop", lastAt: "2026-11-10T10:00:00.000Z" }),
];

function open(userId = "usr_x") {
  const Host = defineComponent({ render: () => h(TooltipProvider, null, { default: () => h(UserDialogInstancesTab, { userId, isActive: true }) }) });
  return mount(Host, { attachTo: document.body });
}

function worlds(wrapper: ReturnType<typeof open>): string[] {
  return wrapper.findAll("tbody tr").map((row) => row.findAll('[data-testid="person-name"]')[0]?.text() ?? "");
}

describe("UserDialogInstancesTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.userDialog.activeTab = "Info";
    mocks.userDialog.lastActiveTab = "Info";
    mocks.getUserWhereSeen.mockResolvedValue(ENTRIES);
  });

  test("lists every instance newest first with friend names instead of a count", async () => {
    const wrapper = open();
    await flushPromises();
    expect(mocks.getUserWhereSeen).toHaveBeenCalledWith("usr_x");
    expect(worlds(wrapper)).toEqual(["Miami Beach", "Black Cat", "Rooftop"]);
    expect(wrapper.get('[data-testid="instances-count"]').text()).toContain('{"count":3}');
    const friends = wrapper.findAll('[data-testid="instances-friends"]')[0];
    expect(friends?.findAll('[data-testid="person-name"]').map((cell) => cell.text())).toEqual(["Alice", "Bob"]);
    const extra = friends?.get('[data-testid="instances-friends-extra"]');
    expect(extra?.text()).toBe("+1");
    expect(extra?.attributes("title")).toBe("Alice, Bob, Cora");
    await friends?.findAll('[data-testid="person-name"]')[1]?.trigger("click");
    expect(mocks.showUserDialog).toHaveBeenCalledWith("usr_f2");
    wrapper.unmount();
  });

  test("shows Info only where the instance has details and opens it", async () => {
    const wrapper = open();
    await flushPromises();
    const buttons = wrapper.findAll('[data-testid="instances-info"]');
    expect(buttons).toHaveLength(1);
    await buttons[0]?.trigger("click");
    expect(mocks.showPreviousInstancesInfoDialog).toHaveBeenCalledWith("wrld_b:2");
    wrapper.unmount();
  });

  test("opens creators as groups or users", async () => {
    const wrapper = open();
    await flushPromises();
    const rows = wrapper.findAll("tbody tr");
    await rows[0]?.findAll('[data-testid="person-name"]')[1]?.trigger("click");
    expect(mocks.showGroupDialog).toHaveBeenCalledWith("grp_club");
    await rows[1]?.findAll('[data-testid="person-name"]')[1]?.trigger("click");
    expect(mocks.showUserDialog).toHaveBeenCalledWith("usr_ann");
    wrapper.unmount();
  });

  test("search matches friend names as well as worlds and creators", async () => {
    const wrapper = open();
    await flushPromises();
    await wrapper.get('[data-testid="instances-search"]').setValue("cora");
    expect(worlds(wrapper)).toEqual(["Miami Beach"]);
    await wrapper.get('[data-testid="instances-search"]').setValue("ann");
    expect(worlds(wrapper)).toEqual(["Black Cat"]);
    expect(wrapper.get('[data-testid="instances-search"]').attributes("maxlength")).toBe("100");
    wrapper.unmount();
  });

  test("opens already narrowed to a kind from the Activity links", async () => {
    openWhereSeen("hosted");
    expect(mocks.userDialog.activeTab).toBe("Activity");
    const wrapper = open();
    await flushPromises();
    expect(worlds(wrapper)).toEqual(["Rooftop"]);
    wrapper.unmount();
  });

  test("refresh reads the history again and failures are logged", async () => {
    const wrapper = open();
    await flushPromises();
    mocks.getUserWhereSeen.mockRejectedValueOnce(new Error("locked"));
    await wrapper.get('[data-testid="instances-refresh"]').trigger("click");
    await flushPromises();
    expect(mocks.getUserWhereSeen).toHaveBeenCalledTimes(2);
    expect(mocks.logError).toHaveBeenCalled();
    expect(worlds(wrapper)).toEqual(["Miami Beach", "Black Cat", "Rooftop"]);
    wrapper.unmount();
  });

  test("keeps column min-width under 700px and separates kind metadata from world title", async () => {
    const wrapper = open();
    await flushPromises();
    const minWidth = Number(
      wrapper
        .get("table")
        .attributes("style")
        ?.match(/min-width:\s*(\d+)px/)?.[1] ?? "0"
    );
    expect(Number.isFinite(minWidth)).toBe(true);
    expect(minWidth).toBeGreaterThan(0);
    expect(minWidth).toBeLessThanOrEqual(700);
    const kind = wrapper.findAll('[data-testid="instances-kind"]')[0];
    expect(kind?.text()).toContain("dialog.user.where_seen.sighted");
    expect(kind?.text()).toContain('{"count":3}');
    wrapper.unmount();
  });
});
