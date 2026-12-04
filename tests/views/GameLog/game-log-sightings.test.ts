import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import dayjs from "dayjs";
import { KeepAlive, defineComponent, h, reactive, ref } from "vue";
import { TooltipProvider } from "reka-ui";

import type { SightingFilters, SightingPersonRef, SightingRow } from "../../../src/shared/utils/instance-sightings";
import { createGameLogEntityFilters } from "../../../src/stores/gameLog/entity-filters";

type RouteMock = { name: string; query: Readonly<Record<string, unknown>> };
const mocks = vi.hoisted(() => {
  const cachedUsers = new Map<string, { displayName?: string }>();
  const cachedGroups = new Map<string, { name?: string }>();
  return {
    showUserDialog: vi.fn<(userId: unknown) => void>(),
    showGroupDialog: vi.fn<(groupId: string) => void>(),
    showPreviousInstancesInfoDialog: vi.fn<(location: string) => void>(),
    searchInstanceSightings: vi.fn<(filters: SightingFilters) => Promise<SightingRow[]>>(),
    routerReplace: vi.fn<(to: { name?: string; query?: Readonly<Record<string, unknown>> }) => Promise<void>>(),
    cachedUsers,
    cachedGroups,
    lookupUser: vi.fn<(ref: { displayName?: string }) => Promise<void>>(),
    toastError: vi.fn<(message: string) => void>(),
    logError: vi.fn<(err: unknown) => void>(),
  };
});

const route = reactive<RouteMock>({ name: "game-log", query: {} });
const entityFilters = createGameLogEntityFilters({
  cachedUsers: mocks.cachedUsers,
  cachedGroups: mocks.cachedGroups,
});

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key, locale: ref("en-US") }) }));
vi.mock("vue-router", () => ({ useRoute: () => route, useRouter: () => ({ replace: mocks.routerReplace }) }));
vi.mock("vue-sonner", () => ({ toast: { error: mocks.toastError } }));
vi.mock("../../../src/plugins/i18n", () => ({ i18n: { global: { t: (key: string) => key } } }));
vi.mock("../../../src/coordinators/date-coordinator", () => ({ formatDateFilter: (value: string, format: string) => `${format}:${value}` }));
vi.mock("../../../src/coordinators/user-coordinator", () => ({ showUserDialog: mocks.showUserDialog, lookupUser: mocks.lookupUser }));
vi.mock("../../../src/coordinators/group-dialog-coordinator", () => ({ showGroupDialog: mocks.showGroupDialog }));
vi.mock("../../../src/services/database", () => ({ database: { searchInstanceSightings: mocks.searchInstanceSightings } }));
vi.mock("../../../src/stores/settings/appearance", () => ({
  useAppearanceSettingsStore: () => ({ tablePageSizes: [10, 25, 50], tablePageSize: 25, weekStartsOn: 0 }),
}));
vi.mock("../../../src/stores/instance", () => ({
  useInstanceStore: () => ({ showPreviousInstancesInfoDialog: mocks.showPreviousInstancesInfoDialog }),
}));
vi.mock("../../../src/stores/gameLog", () => ({
  useGameLogStore: () => ({
    sessionsCreator: entityFilters.creator,
    sessionsParticipant: entityFilters.participant,
    entityCreatorDisplay: entityFilters.entityCreatorDisplay,
    entityParticipantDisplay: entityFilters.entityParticipantDisplay,
    setEntityFilterInput: entityFilters.setEntityFilterInput,
    applyEntityFilter: entityFilters.applyEntityFilter,
    clearEntityFilters: entityFilters.clearEntityFilters,
    isSightingsRouteApplied: entityFilters.isSightingsRouteApplied,
    markSightingsRouteApplied: entityFilters.markSightingsRouteApplied,
    resetAppliedSightingsRoute: entityFilters.resetAppliedSightingsRoute,
  }),
}));
vi.mock("../../../src/stores/vrcx-messages", () => ({ logError: mocks.logError }));
vi.mock("@internationalized/date", () => ({
  getLocalTimeZone: () => "UTC",
  today: () => ({}),
  fromDate: (date: Date) => ({ toDate: () => date }),
}));
vi.mock("../../../src/components/ui/popover/Popover.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("../../../src/components/ui/popover/PopoverTrigger.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("../../../src/components/ui/popover/PopoverContent.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("../../../src/components/ui/range-calendar/RangeCalendar.vue", () => ({
  default: {
    emits: ["update:modelValue"],
    template:
      '<button data-testid="set-date-range" @click="$emit(\'update:modelValue\', { start: { toDate: () => new Date(2026, 10, 10) }, end: { toDate: () => new Date(2026, 10, 12) } })">range</button>',
  },
}));
vi.mock("../../../src/components/Location.vue", () => ({
  default: (props: { location?: string; hint?: string }) => h("span", { "data-location": props.location }, props.hint ?? props.location),
}));

import GameLogSightings from "../../../src/views/GameLog/components/GameLogSightings.vue";
import { createSightingColumns } from "../../../src/views/GameLog/sighting-columns.tsx";

const NOW = Date.UTC(2026, 10, 12, 12);
const LONG = "N".repeat(5000);

function person(displayName: string, userId = "", isFriend = false): SightingPersonRef {
  return { userId, displayName, isFriend };
}

function seen(
  id: string,
  at: string,
  worldName: string,
  creatorId: string,
  creatorName: string,
  people: SightingPersonRef[],
  unnamedCount: number,
  location = `wrld_${id}:1`
): SightingRow {
  return {
    id,
    at,
    location,
    worldName,
    creatorId,
    creatorName,
    userCount: people.length + unnamedCount,
    capacity: 60,
    people,
    peopleCount: people.length + unnamedCount,
    unnamedCount,
    source: "discover",
  };
}

const Host = defineComponent({ render: () => h(TooltipProvider, null, { default: () => h(KeepAlive, null, { default: () => h(GameLogSightings) }) }) });

async function open() {
  const wrapper = mount(Host, { attachTo: document.body });
  await flushPromises();
  return wrapper;
}

function names(wrapper: Awaited<ReturnType<typeof open>>): string[] {
  return wrapper.findAll('[data-testid="person-name"]').map((cell) => cell.text());
}

const EMPTY = { query: "", creator: "", participant: "", source: "", dateFrom: "", dateTo: "" };

describe("GameLogSightings.vue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    route.name = "game-log";
    route.query = {};
    mocks.routerReplace.mockImplementation((to) => {
      if (to.name) {
        route.name = to.name;
      }
      route.query = to.query ?? {};
      return Promise.resolve();
    });
    mocks.cachedUsers.clear();
    mocks.cachedGroups.clear();
    entityFilters.clearEntityFilters();
    entityFilters.resetAppliedSightingsRoute();
    vi.setSystemTime(NOW);
    localStorage.clear();
    mocks.lookupUser.mockResolvedValue();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("lists the instances seen with who made them, icon friend indicator, and info action", async () => {
    mocks.searchInstanceSightings.mockResolvedValue([
      seen("1", "2026-11-10T10:00:00.000Z", "Black Cat", "", "", [person("Ann")], 0),
      seen("2", "2026-11-12T10:00:00.000Z", "Miami Beach", "usr_owner", "Sheepa", [person("Amnesty", "usr_f", true), person("Bob")], 4),
      seen("3", "2026-11-11T10:00:00.000Z", "", "grp_1", "Party Club", [], 0),
      seen("4", "2026-11-09T10:00:00.000Z", "", "grp_2", "", [], 0, ""),
    ]);
    const wrapper = await open();
    expect(names(wrapper)).toEqual(["Sheepa", "Amnesty", "Bob", "Party Club", "Ann", "grp_2"]);
    expect(wrapper.findAll('[data-testid="sighting-creator"]').map((cell) => cell.text())).toEqual(["Sheepa", "Party Club", "", "grp_2"]);
    const friendBadges = wrapper.findAll('[data-testid="sighting-friend"]');
    expect(friendBadges).toHaveLength(1);
    expect(friendBadges[0]?.text()).toBe("");
    expect(friendBadges[0]?.find("svg").exists()).toBe(true);
    expect(wrapper.get('[data-testid="sighting-extra"]').text()).toBe("+4");
    expect(wrapper.text()).toContain("6/60");
    expect(wrapper.findAll('[data-testid="sighting-world"] [data-location]').map((cell) => cell.attributes("data-location"))).toEqual([
      "wrld_2:1",
      "wrld_3:1",
      "wrld_1:1",
      "",
    ]);
    const infoButtons = wrapper.findAll('[data-testid="sighting-info"]');
    expect(infoButtons).toHaveLength(3);
    await infoButtons[0]?.trigger("click");
    expect(mocks.showPreviousInstancesInfoDialog).toHaveBeenCalledWith("wrld_2:1");
    const people = wrapper.findAll('[data-testid="person-name"]');
    await people[0]?.trigger("click");
    expect(mocks.showUserDialog).toHaveBeenCalledWith("usr_owner");
    await people[1]?.trigger("click");
    expect(mocks.showUserDialog).toHaveBeenCalledWith("usr_f");
    await people[2]?.trigger("click");
    expect(mocks.lookupUser).toHaveBeenCalledWith({ displayName: "Bob" });
    await people[3]?.trigger("click");
    expect(mocks.showGroupDialog).toHaveBeenCalledWith("grp_1");
    expect(wrapper.get('[data-testid="filter-query"]').attributes("maxlength")).toBe("100");
    wrapper.unmount();
  });

  test("keeps balanced sighting column sizes within 750px total width", () => {
    const columns = createSightingColumns({
      onOpenUser: vi.fn(),
      onOpenGroup: vi.fn(),
      onLookUp: vi.fn(),
      onFilterCreator: vi.fn(),
      onOpenInfo: vi.fn(),
    });
    const totalSize = columns.reduce((sum, column) => sum + (column.size ?? 0), 0);
    expect(totalSize).toBeLessThanOrEqual(750);
  });

  test("asks the database again once typing stops and clears back to everything", async () => {
    mocks.searchInstanceSightings.mockResolvedValue([seen("1", "2026-11-10T10:00:00.000Z", "Black Cat", "", "", [person("Ann")], 0)]);
    const wrapper = await open();
    expect(mocks.searchInstanceSightings).toHaveBeenLastCalledWith(EMPTY);
    expect(wrapper.find('[data-testid="filter-clear"]').exists()).toBe(false);
    await wrapper.get('[data-testid="filter-query"]').setValue("bl");
    await wrapper.get('[data-testid="filter-query"]').setValue("black");
    await wrapper.get('[data-testid="filter-participant"]').setValue("Ann");
    expect(mocks.searchInstanceSightings).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(300);
    await flushPromises();
    expect(mocks.searchInstanceSightings).toHaveBeenCalledTimes(2);
    expect(mocks.searchInstanceSightings).toHaveBeenLastCalledWith({ ...EMPTY, query: "black", participant: "Ann" });
    await wrapper.get('[data-testid="filter-clear"]').trigger("click");
    await vi.advanceTimersByTimeAsync(300);
    await flushPromises();
    expect(mocks.searchInstanceSightings).toHaveBeenLastCalledWith(EMPTY);
    expect(wrapper.find('[data-testid="filter-clear"]').exists()).toBe(false);
    wrapper.unmount();
  });

  test("filters by date range from the calendar popover and clears date filters back to empty", async () => {
    mocks.searchInstanceSightings.mockResolvedValue([]);
    const wrapper = await open();
    await wrapper.get('[data-testid="set-date-range"]').trigger("click");
    await wrapper.get('[data-testid="filter-date-apply"]').trigger("click");
    await flushPromises();
    expect(wrapper.find('[data-testid="filter-clear"]').exists()).toBe(true);
    expect(mocks.searchInstanceSightings).toHaveBeenCalledTimes(2);
    expect(mocks.searchInstanceSightings).toHaveBeenLastCalledWith({
      ...EMPTY,
      dateFrom: dayjs(new Date(2026, 10, 10))
        .startOf("day")
        .toISOString(),
      dateTo: dayjs(new Date(2026, 10, 12))
        .endOf("day")
        .toISOString(),
    });
    await wrapper.get('[data-testid="filter-date-clear"]').trigger("click");
    await flushPromises();
    expect(mocks.searchInstanceSightings).toHaveBeenLastCalledWith(EMPTY);
    expect(wrapper.find('[data-testid="filter-clear"]').exists()).toBe(false);
    wrapper.unmount();
  });

  test("filters by a row's creator using its ID while showing the human name and clears override on edit", async () => {
    mocks.searchInstanceSightings.mockResolvedValue([seen("2", "2026-11-12T10:00:00.000Z", "Miami Beach", "usr_owner", "Sheepa", [], 0)]);
    const wrapper = await open();
    await wrapper.get('[data-testid="sighting-filter-creator"]').trigger("click");
    await vi.advanceTimersByTimeAsync(300);
    await flushPromises();
    expect(mocks.searchInstanceSightings).toHaveBeenLastCalledWith({ ...EMPTY, creator: "usr_owner" });
    const creatorInput = wrapper.get<HTMLInputElement>('[data-testid="filter-creator"]');
    expect(creatorInput.element.value).toBe("Sheepa");

    await creatorInput.setValue("Sheep");
    await vi.advanceTimersByTimeAsync(300);
    await flushPromises();
    expect(mocks.searchInstanceSightings).toHaveBeenLastCalledWith({ ...EMPTY, creator: "Sheep" });
    expect(creatorInput.element.value).toBe("Sheep");
    wrapper.unmount();
  });

  test("opens already filtered from a link with human-readable creatorName and cached user fallback", async () => {
    mocks.cachedUsers.set("usr_x", { displayName: "Xavier" });
    route.query = {
      view: "sightings",
      participant: "usr_x",
      source: "applied",
      creator: ["grp_1", "grp_2"],
      creatorName: "Party Club",
      dateFrom: "2026-11-01",
      dateTo: "2026-11-12",
    };
    mocks.searchInstanceSightings.mockResolvedValue([]);
    const wrapper = await open();
    expect(mocks.searchInstanceSightings).toHaveBeenCalledTimes(1);
    expect(mocks.searchInstanceSightings).toHaveBeenCalledWith({
      query: "",
      creator: "grp_1",
      participant: "usr_x",
      source: "applied",
      dateFrom: "2026-11-01",
      dateTo: "2026-11-12",
    });
    expect(mocks.routerReplace).toHaveBeenCalledWith({ name: "game-log" });
    expect(wrapper.get<HTMLInputElement>('[data-testid="filter-creator"]').element.value).toBe("Party Club");
    expect(wrapper.get<HTMLInputElement>('[data-testid="filter-participant"]').element.value).toBe("Xavier");
    expect(wrapper.find('[data-testid="filter-clear"]').exists()).toBe(true);
    wrapper.unmount();
  });

  test("re-applies the same sightings drill-down cleanly after clearing filters", async () => {
    route.query = { view: "sightings", creator: "usr_owner", creatorName: "Sheepa" };
    mocks.searchInstanceSightings.mockResolvedValue([]);
    const wrapper = await open();
    expect(mocks.searchInstanceSightings).toHaveBeenLastCalledWith({ ...EMPTY, creator: "usr_owner" });
    expect(wrapper.get<HTMLInputElement>('[data-testid="filter-creator"]').element.value).toBe("Sheepa");
    expect(route.query).toEqual({});

    await wrapper.get('[data-testid="filter-clear"]').trigger("click");
    await vi.advanceTimersByTimeAsync(300);
    await flushPromises();
    expect(mocks.searchInstanceSightings).toHaveBeenLastCalledWith(EMPTY);
    expect(wrapper.get<HTMLInputElement>('[data-testid="filter-creator"]').element.value).toBe("");

    route.query = { view: "sightings", creator: "usr_owner", creatorName: "Sheepa" };
    await flushPromises();
    expect(mocks.searchInstanceSightings).toHaveBeenLastCalledWith({ ...EMPTY, creator: "usr_owner" });
    expect(wrapper.get<HTMLInputElement>('[data-testid="filter-creator"]').element.value).toBe("Sheepa");
    expect(route.query).toEqual({});
    wrapper.unmount();
  });

  test("ignores filters in the link of another page", async () => {
    route.name = "tools";
    route.query = { participant: "usr_x" };
    mocks.searchInstanceSightings.mockResolvedValue([]);
    const wrapper = await open();
    expect(mocks.searchInstanceSightings).toHaveBeenCalledWith(EMPTY);
    wrapper.unmount();
  });

  test("keeps a crowded sighting with oversized names inside its cell", async () => {
    const crowd = Array.from({ length: 80 }, (_, position) => person(position === 0 ? LONG : `Guest ${String(position).padStart(2, "0")}`));
    mocks.searchInstanceSightings.mockResolvedValue([seen("1", "2026-11-12T10:00:00.000Z", LONG, "usr_owner", LONG, crowd, 9)]);
    const wrapper = await open();
    expect(names(wrapper)).toHaveLength(7);
    for (const cell of wrapper.findAll('[data-testid="person-name"]')) {
      expect(cell.classes()).toEqual(expect.arrayContaining(["min-w-0", "max-w-full", "truncate"]));
    }
    expect(wrapper.get('[data-testid="sighting-extra"]').text()).toBe("+83");
    expect(wrapper.get('[data-testid="sighting-people"]').classes()).toEqual(expect.arrayContaining(["min-w-0", "flex-wrap"]));
    expect(wrapper.get('[data-testid="sighting-creator"]').classes()).toContain("min-w-0");
    wrapper.unmount();
  });

  test("refresh reads the log again", async () => {
    mocks.searchInstanceSightings.mockResolvedValue([]);
    const wrapper = await open();
    await wrapper.get('[data-testid="instance-log-refresh"]').trigger("click");
    await flushPromises();
    expect(mocks.searchInstanceSightings).toHaveBeenCalledTimes(2);
    wrapper.unmount();
  });

  test("says so when the log cannot be read and leaves refresh usable", async () => {
    mocks.searchInstanceSightings.mockRejectedValue(new Error("locked"));
    const wrapper = await open();
    expect(mocks.toastError).toHaveBeenCalledWith("view.tools.instance_log.load_failed");
    expect(names(wrapper)).toEqual([]);
    expect(wrapper.get('[data-testid="instance-log-refresh"]').attributes("disabled")).toBeUndefined();
    wrapper.unmount();
  });
});
