import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { KeepAlive, defineComponent, h, ref } from "vue";
import type { DatabaseRow } from "../../../src/services/sqlite";
import type { FriendLogHistoryRow, FriendLogTable } from "../../../src/stores/friend-types";

type PaginationMock = {
  pageIndex: number;
  pageSize: number;
};

type FriendLogVm = {
  deleteFriendLog: (row: FriendLogHistoryRow) => void;
};

const mocks = await vi.hoisted(async () => {
  const { ref } = await import("vue");
  return {
    hideUnfriends: ref(false),
    friendLogHistoryTotal: ref(580),
    sorting: ref<{ id: string; desc: boolean }[]>([]),
    loadPage: vi.fn<ReturnType<typeof createFriendHistory>["load"]>().mockResolvedValue(undefined),
    waitForWrites: vi.fn<() => Promise<void>>(),
    countHistory: vi.fn<typeof friendLogHistory.getFriendLogHistoryCount>(),
    queryHistory: vi.fn<typeof friendLogHistory.getFriendLogHistoryPage>(),
    friendLogTable: ref<FriendLogTable>({
      loading: false,
      data: [],
      filters: [
        { prop: "type", value: [] },
        { prop: "displayName", value: "" },
        { prop: "type", value: false },
      ],
      pageSizeLinked: true,
    }),
    pagination: ref<PaginationMock>({
      pageIndex: 3,
      pageSize: 10,
    }),
    configSetString: vi.fn<(key: string, value: string) => Promise<void>>(),
    filtersReady: Promise.resolve(),
    setTypeFilter: vi.fn<(value: unknown) => boolean>(),
    deleteFriendLogHistory: vi.fn<(row: FriendLogHistoryRow) => Promise<void>>().mockResolvedValue(undefined),
    removeFromArray: vi.fn((arr: FriendLogHistoryRow[], row: FriendLogHistoryRow) => {
      const idx = arr.indexOf(row);
      if (idx !== -1) {
        arr.splice(idx, 1);
      }
    }),
  };
});

vi.mock("pinia", () => ({
  storeToRefs: (store: unknown) => store,
}));

vi.mock("vue-i18n", async () => {
  const { ref } = await import("vue");
  return {
    useI18n: () => ({
      t: (key: string) => key,
      locale: ref("en"),
    }),
  };
});

vi.mock("../../../src/stores/settings/appearance", () => ({
  useAppearanceSettingsStore: () => ({
    tablePageSizes: [10, 25, 50],
    tablePageSize: 25,
    hideUnfriends: mocks.hideUnfriends,
  }),
}));
vi.mock("../../../src/stores/friend", () => ({
  useFriendStore: () => ({
    friendLogTable: mocks.friendLogTable,
    friendLogHistoryTotal: mocks.friendLogHistoryTotal,
    loadFriendLogHistoryPage: mocks.loadPage,
    get friendLogFiltersReady() {
      return mocks.filtersReady;
    },
    setFriendLogTypeFilter: mocks.setTypeFilter,
  }),
}));
vi.mock("../../../src/stores/modal", () => ({
  useModalStore: () => ({
    confirm: vi.fn().mockResolvedValue({ ok: true }),
  }),
}));
vi.mock("../../../src/stores/vrcx", () => ({
  useVrcxStore: () => ({
    maxTableSize: 100,
  }),
}));

vi.mock("../../../src/lib/table/use-vrcx-vue-table", () => ({
  useVrcxVueTable: (options: { data: FriendLogHistoryRow[] }) => ({
    table: {
      getFilteredRowModel: () => ({ rows: options.data }),
    },
    pagination: mocks.pagination,
    sorting: mocks.sorting,
  }),
}));

vi.mock("../../../src/views/FriendLog/columns.tsx", () => ({
  createColumns: () => [],
}));

vi.mock("../../../src/components/ui/data-table/DataTableLayout.vue", () => ({
  default: {
    props: ["totalItems", "onPageSizeChange"],
    template:
      '<div data-testid="friend-log-layout">' +
      '<slot name="toolbar" />' +
      '<button data-testid="page-size-50" @click="onPageSizeChange?.(50)">page-size</button>' +
      '<span data-testid="total-items">{{ totalItems }}</span>' +
      "</div>",
  },
}));

vi.mock("../../../src/components/ui/select/Select.vue", () => ({
  default: {
    emits: ["update:modelValue"],
    template: "<div><button data-testid=\"set-type-filter\" @click=\"$emit('update:modelValue', ['Friend'])\">set-filter</button><slot /></div>",
  },
}));
vi.mock("../../../src/components/ui/select/SelectContent.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("../../../src/components/ui/select/SelectGroup.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("../../../src/components/ui/select/SelectItem.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("../../../src/components/ui/select/SelectTrigger.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("../../../src/components/ui/select/SelectValue.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));

vi.mock("../../../src/components/ui/input-group/InputGroupField.vue", () => ({
  default: {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
  },
}));

vi.mock("../../../src/services/config", () => ({
  configRepository: {
    setString: (key: string, value: string) => mocks.configSetString(key, value),
  },
}));

vi.mock("../../../src/services/database", () => ({
  database: {
    deleteFriendLogHistory: (row: FriendLogHistoryRow) => mocks.deleteFriendLogHistory(row),
    waitForFriendLogHistoryWrites: mocks.waitForWrites,
    getFriendLogHistoryCount: mocks.countHistory,
    getFriendLogHistoryPage: mocks.queryHistory,
  },
}));

vi.mock("../../../src/services/sqlite", () => ({
  sqliteService: { run: (call: Promise<void>) => call, rows: (call: Promise<DatabaseRow[]>) => call },
}));

vi.mock("../../../src/shared/utils/base/array", () => ({
  removeFromArray: (arr: FriendLogHistoryRow[], row: FriendLogHistoryRow) => mocks.removeFromArray(arr, row),
}));

vi.mock("../../../src/services/watch-state", () => ({ watchState: { isLoggedIn: true } }));

import FriendLog from "../../../src/views/FriendLog/FriendLog.vue";
import DashboardPanel from "../../../src/views/Dashboard/components/DashboardPanel.vue";
import { friendLogHistory } from "../../../src/services/database/friend-log-history";
import { createFriendHistory } from "../../../src/stores/friend-history";

vi.mock("../../../src/views/Dashboard/components/panel-registry", async () => ({
  panelComponentMap: { "friend-log": (await import("../../../src/views/FriendLog/FriendLog.vue")).default },
}));
vi.mock("../../../src/views/Dashboard/components/PanelSelector.vue", () => ({ default: { template: "<div />" } }));

function makeRow(row: Partial<FriendLogHistoryRow>): FriendLogHistoryRow {
  return {
    rowId: null,
    created_at: null,
    type: null,
    userId: null,
    displayName: null,
    friendNumber: null,
    ...row,
  };
}

function isFriendLogVm(value: unknown): value is FriendLogVm {
  return typeof value === "object" && value !== null && "deleteFriendLog" in value;
}

function requireFriendLogVm(value: unknown): FriendLogVm {
  if (!isFriendLogVm(value)) {
    throw new Error("FriendLog.vue did not expose its setup state");
  }
  return value;
}

enableAutoUnmount(afterEach);
afterEach(() => vi.unstubAllGlobals());

describe("FriendLog.vue", () => {
  beforeEach(() => {
    mocks.hideUnfriends.value = false;
    mocks.loadPage.mockReset().mockResolvedValue(undefined);
    mocks.waitForWrites.mockReset().mockResolvedValue(undefined);
    mocks.countHistory.mockReset();
    mocks.queryHistory.mockReset();
    mocks.friendLogTable.value = {
      loading: false,
      data: [],
      filters: [
        { prop: "type", value: [] },
        { prop: "displayName", value: "" },
        { prop: "type", value: false },
      ],
      pageSizeLinked: true,
    };
    mocks.pagination.value = {
      pageIndex: 3,
      pageSize: 10,
    };
    mocks.configSetString.mockReset();
    mocks.configSetString.mockResolvedValue(undefined);
    mocks.filtersReady = Promise.resolve();
    mocks.sorting.value = [];
    mocks.setTypeFilter.mockReset().mockImplementation((value) => {
      const filter = mocks.friendLogTable.value.filters[0];
      if (filter) filter.value = Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
      return true;
    });
    mocks.deleteFriendLogHistory.mockReset().mockResolvedValue(undefined);
    mocks.removeFromArray.mockClear();
  });

  test.each(["friend-log", { key: "friend-log", config: {} }])("loads inside a dashboard panel without a Friend Log route: %j", async (panelData) => {
    const wrapper = mount(DashboardPanel, { props: { panelData } });
    expect(wrapper.findComponent(FriendLog).exists()).toBe(true);
    await vi.waitFor(() => expect(mocks.loadPage).toHaveBeenCalled());
    expect(mocks.loadPage.mock.calls[0]?.slice(0, 2)).toEqual([0, 10]);
    wrapper.unmount();
  });

  test("syncs hideUnfriends setting to table filter via watcher", () => {
    mocks.hideUnfriends.value = true;
    mount(FriendLog);

    expect(mocks.friendLogTable.value.filters[2]?.value).toBe(true);
  });

  test("loads a server page and displays the full filtered count", async () => {
    const alice = makeRow({
      rowId: 1,
      type: "Friend",
      displayName: "Alice",
      userId: "usr_alice",
      created_at: "2026-03-08T00:00:00.000Z",
    });
    mocks.friendLogTable.value.data = [
      alice,
      makeRow({
        rowId: 2,
        type: "Friend",
        displayName: "Bob",
        userId: "usr_bob",
        created_at: "2026-03-09T00:00:00.000Z",
      }),
      makeRow({
        rowId: 3,
        type: "Unfriend",
        displayName: "Alice2",
        userId: "usr_alice2",
        created_at: "2026-03-10T00:00:00.000Z",
      }),
    ];
    mocks.friendLogTable.value.filters = [
      { prop: "type", value: ["Friend"] },
      { prop: "displayName", value: "ali" },
      { prop: "type", value: true },
    ];
    const wrapper = mount(FriendLog);

    await vi.waitFor(() => expect(mocks.loadPage).toHaveBeenCalledWith(0, 10, false, true));
    expect(wrapper.get('[data-testid="total-items"]').text()).toBe("580");
  });

  test("routes type filter changes through the persisted store filter", async () => {
    const wrapper = mount(FriendLog);

    await wrapper.get('[data-testid="set-type-filter"]').trigger("click");

    expect(mocks.friendLogTable.value.filters[0]?.value).toEqual(["Friend"]);
    expect(mocks.setTypeFilter).toHaveBeenCalledExactlyOnceWith(["Friend"]);
  });

  test("deletes deletable friend log row and writes to database", () => {
    const row = makeRow({
      rowId: 55,
      type: "Friend",
      userId: "usr_55",
      created_at: "2026-03-08T00:00:00.000Z",
    });
    mocks.friendLogTable.value.data = [row];
    const wrapper = mount(FriendLog);

    const vm = requireFriendLogVm(wrapper.vm);
    vm.deleteFriendLog(row);

    expect(mocks.removeFromArray).toHaveBeenCalledWith(mocks.friendLogTable.value.data, row);
    expect(mocks.deleteFriendLogHistory).toHaveBeenCalledWith(row);
  });

  test("removes incomplete friend log row without writing to database", () => {
    const row = makeRow({ rowId: 56 });
    mocks.friendLogTable.value.data = [row];
    const wrapper = mount(FriendLog);

    const vm = requireFriendLogVm(wrapper.vm);
    vm.deleteFriendLog(row);

    expect(mocks.removeFromArray).toHaveBeenCalledWith(mocks.friendLogTable.value.data, row);
    expect(mocks.deleteFriendLogHistory).not.toHaveBeenCalled();
  });

  test("loads the first page once on mount without re-triggering its own watcher", async () => {
    mount(FriendLog);
    await flushPromises();

    expect(mocks.loadPage).toHaveBeenCalledTimes(1);
    expect(mocks.loadPage).toHaveBeenCalledWith(0, 10, false, true);
    expect(mocks.pagination.value.pageIndex).toBe(0);
  });

  test("reloads once when the cached view returns after its rows were cleared", async () => {
    const isFriendLogVisible = ref(true);
    const OtherView = defineComponent(() => () => h("div", "Other page"));
    const RouteView = defineComponent(() => () => h(KeepAlive, null, () => (isFriendLogVisible.value ? h(FriendLog) : h(OtherView))));
    const firstRow = makeRow({ rowId: 1, displayName: "First visit" });
    const nextRow = makeRow({ rowId: 2, displayName: "Return visit" });
    mocks.loadPage
      .mockImplementationOnce(() => {
        mocks.friendLogTable.value.data = [firstRow];
        return Promise.resolve();
      })
      .mockImplementationOnce(() => {
        mocks.friendLogTable.value.data = [nextRow];
        return Promise.resolve();
      });

    const wrapper = mount(RouteView);
    await flushPromises();
    const originalLayout = wrapper.get('[data-testid="friend-log-layout"]').element;
    expect(mocks.friendLogTable.value.data).toEqual([firstRow]);
    expect(mocks.loadPage).toHaveBeenCalledTimes(1);

    isFriendLogVisible.value = false;
    mocks.friendLogTable.value.data = [];
    await flushPromises();
    expect(mocks.loadPage).toHaveBeenCalledTimes(1);

    isFriendLogVisible.value = true;
    await flushPromises();
    expect(wrapper.get('[data-testid="friend-log-layout"]').element).toBe(originalLayout);
    expect(mocks.friendLogTable.value.data).toEqual([nextRow]);
    expect(mocks.loadPage).toHaveBeenCalledTimes(2);
    expect(mocks.loadPage).toHaveBeenLastCalledWith(0, 10, false, true);
  });

  test("only loads for the current activation when a write spans two visits", async () => {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    mocks.waitForWrites.mockReturnValue(promise);
    const isFriendLogVisible = ref(true);
    const OtherView = defineComponent(() => () => h("div", "Other page"));
    const RouteView = defineComponent(() => () => h(KeepAlive, null, () => (isFriendLogVisible.value ? h(FriendLog) : h(OtherView))));

    const wrapper = mount(RouteView);
    expect(mocks.waitForWrites).toHaveBeenCalledTimes(1);

    isFriendLogVisible.value = false;
    await flushPromises();
    expect(wrapper.text()).toBe("Other page");

    isFriendLogVisible.value = true;
    await flushPromises();
    expect(mocks.waitForWrites).toHaveBeenCalledTimes(2);
    expect(mocks.loadPage).not.toHaveBeenCalled();

    resolve(undefined);
    await flushPromises();
    expect(mocks.loadPage).toHaveBeenCalledExactlyOnceWith(0, 10, false, true);
  });

  test("reloads rows after two staggered write failures on reactivation", async () => {
    using errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const history = createFriendHistory(mocks.friendLogTable);
    mocks.loadPage.mockImplementation(history.load);
    mocks.waitForWrites.mockImplementation(() => friendLogHistory.waitForFriendLogHistoryWrites());
    mocks.countHistory.mockImplementation((options) => friendLogHistory.getFriendLogHistoryCount(options));
    mocks.queryHistory.mockImplementation((...args) => friendLogHistory.getFriendLogHistoryPage(...args));
    const isFriendLogVisible = ref(true);
    const OtherView = defineComponent(() => () => h("div", "Other page"));
    const RouteView = defineComponent(() => () => h(KeepAlive, null, () => (isFriendLogVisible.value ? h(FriendLog) : h(OtherView))));
    const oldPage = Promise.withResolvers<DatabaseRow[]>();
    const firstWrite = Promise.withResolvers<undefined>();
    const secondWrite = Promise.withResolvers<undefined>();
    const nextRow = makeRow({ rowId: 2, displayName: "Return visit" });
    const addHistory = vi.fn<() => Promise<void>>().mockReturnValueOnce(firstWrite.promise).mockReturnValueOnce(secondWrite.promise);
    const countHistory = vi.fn<() => Promise<DatabaseRow[]>>().mockResolvedValue([[1]]);
    const queryHistory = vi
      .fn<() => Promise<DatabaseRow[]>>()
      .mockReturnValueOnce(oldPage.promise)
      .mockResolvedValueOnce([[2, null, null, null, nextRow.displayName]]);
    vi.stubGlobal("DatabaseApi", {
      AddFriendLogHistory: addHistory,
      GetFilteredFriendLogHistoryCount: countHistory,
      GetFilteredFriendLogHistoryPage: queryHistory,
    });

    const wrapper = mount(RouteView);
    await flushPromises();
    expect(countHistory).toHaveBeenCalledOnce();
    expect(queryHistory).toHaveBeenCalledOnce();
    expect(mocks.friendLogTable.value.loading).toBe(true);

    isFriendLogVisible.value = false;
    history.reset();
    mocks.friendLogTable.value.data = [];
    await flushPromises();
    expect(wrapper.text()).toBe("Other page");

    const entry = { created_at: "2026-11-20T00:00:00Z", type: "Friend", userId: "usr_one", displayName: "One" };
    friendLogHistory.addFriendLogHistory(entry);
    friendLogHistory.addFriendLogHistory({ ...entry, userId: "usr_two", displayName: "Two" });
    isFriendLogVisible.value = true;
    await flushPromises();

    const firstError = new Error("First Friend Log write failed");
    firstWrite.reject(firstError);
    await flushPromises();
    expect(countHistory).toHaveBeenCalledOnce();
    expect(queryHistory).toHaveBeenCalledOnce();

    const secondError = new Error("Second Friend Log write failed");
    secondWrite.reject(secondError);
    await flushPromises();
    oldPage.resolve([[1, null, null, null, "First visit"]]);
    await flushPromises();

    expect(countHistory).toHaveBeenCalledTimes(2);
    expect(queryHistory).toHaveBeenCalledTimes(2);
    expect(mocks.friendLogTable.value.data).toEqual([nextRow]);
    expect(mocks.friendLogTable.value.loading).toBe(false);
    expect(errorLog.mock.calls).toEqual([[firstError], [secondError]]);
  });

  test("logs a count failure and clears loading", async () => {
    using errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const history = createFriendHistory(mocks.friendLogTable);
    mocks.loadPage.mockImplementation(history.load);
    const countError = new Error("Friend Log count failed");
    mocks.countHistory.mockRejectedValueOnce(countError);

    mount(FriendLog);
    await flushPromises();

    expect(errorLog).toHaveBeenCalledExactlyOnceWith(countError);
    expect(mocks.queryHistory).not.toHaveBeenCalled();
    expect(mocks.friendLogTable.value.loading).toBe(false);
  });

  test("keeps the chosen page and loads it when the page index changes", async () => {
    mount(FriendLog);
    await flushPromises();
    mocks.loadPage.mockClear();

    mocks.pagination.value = { ...mocks.pagination.value, pageIndex: 2 };
    await flushPromises();

    expect(mocks.pagination.value.pageIndex).toBe(2);
    expect(mocks.loadPage).toHaveBeenCalledTimes(1);
    expect(mocks.loadPage).toHaveBeenCalledWith(2, 10, false, false);
  });

  test("returns to the first page and reloads when a filter changes", async () => {
    mount(FriendLog);
    await flushPromises();
    mocks.pagination.value = { ...mocks.pagination.value, pageIndex: 4 };
    await flushPromises();
    mocks.loadPage.mockClear();

    mocks.sorting.value = [{ id: "created_at", desc: false }];
    await flushPromises();

    expect(mocks.pagination.value.pageIndex).toBe(0);
    expect(mocks.loadPage).toHaveBeenCalledWith(0, 10, true, true);
  });

  test("resets page index when page size changes", async () => {
    const wrapper = mount(FriendLog);

    await wrapper.get('[data-testid="page-size-50"]').trigger("click");

    expect(mocks.pagination.value).toEqual({ pageIndex: 0, pageSize: 50 });
  });

  test("shows loading while pending history writes drain", async () => {
    const write = Promise.withResolvers<undefined>();
    mocks.waitForWrites.mockReturnValue(write.promise);
    mount(FriendLog);
    await flushPromises();
    expect(mocks.friendLogTable.value.loading).toBe(true);
    expect(mocks.loadPage).not.toHaveBeenCalled();
    write.resolve(undefined);
    await flushPromises();
    expect(mocks.loadPage).toHaveBeenCalledExactlyOnceWith(0, 10, false, true);
  });

  test("waits for persisted filters before the first query", async () => {
    const ready = Promise.withResolvers<undefined>();
    mocks.filtersReady = ready.promise;
    mount(FriendLog);
    await flushPromises();
    expect(mocks.loadPage).not.toHaveBeenCalled();
    expect(mocks.friendLogTable.value.loading).toBe(true);
    mocks.friendLogTable.value.filters[0] = { prop: "type", value: ["Friend"] };
    ready.resolve(undefined);
    await flushPromises();
    expect(mocks.loadPage).toHaveBeenCalledExactlyOnceWith(0, 10, false, true);
  });

  test("clears loading when the view leaves before writes drain", async () => {
    const write = Promise.withResolvers<undefined>();
    mocks.waitForWrites.mockReturnValue(write.promise);
    const wrapper = mount(FriendLog);
    await flushPromises();
    expect(mocks.friendLogTable.value.loading).toBe(true);
    wrapper.unmount();
    expect(mocks.friendLogTable.value.loading).toBe(false);
    write.resolve(undefined);
    await flushPromises();
    expect(mocks.loadPage).not.toHaveBeenCalled();
  });

  test.each([[[]], [null], [undefined], ["Friend"], [{}]])("loads every row when the type filter is %j", async (value) => {
    mocks.friendLogTable.value.filters[0] = { prop: "type", value };
    mount(FriendLog);
    await flushPromises();
    expect(mocks.loadPage).toHaveBeenCalledExactlyOnceWith(0, 10, false, true);
  });

  test("a filter change on a later page queries once", async () => {
    mount(FriendLog);
    await flushPromises();
    mocks.pagination.value = { ...mocks.pagination.value, pageIndex: 4 };
    await flushPromises();
    mocks.loadPage.mockClear();
    mocks.waitForWrites.mockClear();
    mocks.sorting.value = [{ id: "created_at", desc: true }];
    await flushPromises();
    expect(mocks.waitForWrites).toHaveBeenCalledOnce();
    expect(mocks.loadPage).toHaveBeenCalledExactlyOnceWith(0, 10, false, true);
  });

  test("debounces search typing into one query", async () => {
    vi.useFakeTimers();
    try {
      const wrapper = mount(FriendLog);
      await flushPromises();
      mocks.loadPage.mockClear();
      const input = wrapper.get("input");

      for (const value of ["a", "al", "ali"]) {
        await input.setValue(value);
        vi.advanceTimersByTime(100);
      }
      await flushPromises();
      expect(mocks.loadPage).not.toHaveBeenCalled();

      vi.advanceTimersByTime(300);
      await flushPromises();
      expect(mocks.friendLogTable.value.filters[1]?.value).toBe("ali");
      expect(mocks.loadPage).toHaveBeenCalledExactlyOnceWith(0, 10, false, true);
    } finally {
      vi.useRealTimers();
    }
  });
});
