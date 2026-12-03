import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick, ref } from "vue";

const mocks = vi.hoisted(() => {
  const table = {
    value: { vip: false, filter: [] as string[], search: "", creator: "", participant: "" },
  };
  const lookup = vi.fn<(...args: unknown[]) => Promise<void>>(() => Promise.resolve());
  const route: { name: string; query: Record<string, unknown> } = { name: "game-log", query: {} };
  return {
    lookup,
    clearGameLogTableEntityFilters: vi.fn<(...args: unknown[]) => Promise<void>>(() => {
      table.value.creator = "";
      table.value.participant = "";
      return lookup();
    }),
    setSessionsViewMode: vi.fn<(...args: unknown[]) => Promise<void>>(() => Promise.resolve()),
    table,
    sessionsViewMode: { value: "table", __v_isRef: true },
    route,
  };
});

const tableRef = ref(mocks.table.value);
mocks.clearGameLogTableEntityFilters.mockImplementation(() => {
  tableRef.value.creator = "";
  tableRef.value.participant = "";
  return mocks.lookup();
});

vi.mock("pinia", async (importOriginal) => ({ ...(await importOriginal<typeof import("pinia")>()), storeToRefs: <T>(store: T) => store }));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("vue-router", () => ({ useRoute: () => mocks.route }));
vi.mock("../../../src/stores/gameLog", () => ({
  useGameLogStore: () => ({
    gameLogTableLookup: (...args: unknown[]) => mocks.lookup(...args),
    clearGameLogTableEntityFilters: (...args: unknown[]) => mocks.clearGameLogTableEntityFilters(...args),
    setSessionsViewMode: (...args: unknown[]) => mocks.setSessionsViewMode(...args),
    gameLogTable: tableRef,
    gameLogTableData: ref([]),
    sessionsViewMode: mocks.sessionsViewMode,
  }),
}));
vi.mock("../../../src/stores/settings/appearance", () => ({
  useAppearanceSettingsStore: () => ({
    tablePageSizes: [20, 50],
    tablePageSize: 20,
  }),
}));
vi.mock("../../../src/stores/vrcx", () => ({
  useVrcxStore: () => ({ maxTableSize: 500 }),
}));
vi.mock("../../../src/stores/modal", () => ({
  useModalStore: () => ({ confirm: vi.fn() }),
}));
vi.mock("../../../src/components/ui/data-table/DataTableLayout.vue", () => ({
  default: { template: '<div><slot name="toolbar" /></div>' },
}));
vi.mock("../../../src/components/ui/tooltip/TooltipWrapper.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("../../../src/components/ui/input-group/InputGroupField.vue", () => ({
  default: {
    props: ["modelValue"],
    emits: ["update:modelValue", "keyup.enter"],
    template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" @keyup.enter="$emit(\'keyup.enter\')" />',
  },
}));
vi.mock("@/components/ui/input-group/InputGroupField.vue", () => ({
  default: {
    props: ["modelValue"],
    emits: ["update:modelValue", "keyup.enter"],
    template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" @keyup.enter="$emit(\'keyup.enter\')" />',
  },
}));
vi.mock("@/components/ui/button/Button.vue", () => ({
  default: {
    emits: ["click"],
    template: "<button @click=\"$emit('click')\"><slot /></button>",
  },
}));
vi.mock("@/components/ui/select/Select.vue", () => ({
  default: {
    emits: ["update:modelValue"],
    template: "<button data-testid=\"sel\" @click=\"$emit('update:modelValue', ['Event'])\"><slot /></button>",
  },
}));
vi.mock("@/components/ui/select/SelectTrigger.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("@/components/ui/select/SelectValue.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("@/components/ui/select/SelectContent.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("@/components/ui/select/SelectGroup.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("@/components/ui/select/SelectItem.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("@/components/ui/toggle/Toggle.vue", () => ({
  default: { template: "<button><slot /></button>" },
}));
vi.mock("@/components/ui/toggle-group/ToggleGroup.vue", () => ({
  default: {
    emits: ["update:model-value"],
    template: "<div><slot /></div>",
  },
}));
vi.mock("@/components/ui/toggle-group/ToggleGroupItem.vue", () => ({
  default: {
    props: ["value"],
    template: '<button :data-value="value"><slot /></button>',
  },
}));
vi.mock("lucide-vue-next", () => ({
  Star: { template: "<i />" },
  Logs: { template: "<i />" },
  Table2: { template: "<i />" },
  Binoculars: { template: "<i />" },
  X: { template: "<i />" },
}));
vi.mock("../../../src/views/GameLog/components/GameLogSessions.vue", () => ({
  default: { template: "<div />" },
}));
vi.mock("../../../src/views/GameLog/components/GameLogSightings.vue", () => ({
  default: { template: '<div data-testid="sightings-stub" />' },
}));
vi.mock("../../../src/services/database", () => ({
  database: { deleteGameLogEntry: vi.fn() },
}));
vi.mock("../../../src/shared/utils/base/array", () => ({
  removeFromArray: vi.fn(),
}));
vi.mock("../../../src/lib/table/use-vrcx-vue-table", () => ({
  useVrcxVueTable: () => ({
    table: { getFilteredRowModel: () => ({ rows: [] }) },
    pagination: ref({ pageIndex: 0, pageSize: 20 }),
  }),
}));
vi.mock("../../../src/views/GameLog/columns.tsx", () => ({ createColumns: () => [] }));

import GameLog from "../../../src/views/GameLog/GameLog.vue";

describe("GameLog.vue", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.lookup.mockClear();
    mocks.clearGameLogTableEntityFilters.mockClear();
    mocks.table.value.creator = "";
    mocks.table.value.participant = "";
    mocks.setSessionsViewMode.mockClear();
    mocks.route.name = "game-log";
    mocks.route.query = {};
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("switches to sightings when the link asks for that view", () => {
    mocks.route.query = { view: "sightings", participant: "usr_x" };
    const wrapper = mount(GameLog);
    expect(mocks.setSessionsViewMode).toHaveBeenCalledWith("sightings");
    wrapper.unmount();
  });

  it("stays on the table when the link has no view", () => {
    const wrapper = mount(GameLog);
    expect(mocks.setSessionsViewMode).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("updates filter and triggers lookup when filter changes", async () => {
    const wrapper = mount(GameLog);
    await wrapper.get('[data-testid="sel"]').trigger("click");

    expect(mocks.lookup).toHaveBeenCalled();
    expect(tableRef.value.filter).toEqual(["Event"]);
    wrapper.unmount();
  });

  it("debounces creator and participant filters, clears active filters, and cancels pending timers on unmount", async () => {
    const wrapper = mount(GameLog);
    expect(wrapper.find('[data-testid="gamelog-filter-clear"]').exists()).toBe(false);

    const creator = wrapper.get('[data-testid="gamelog-filter-creator"]');
    await creator.setValue("usr_host");
    expect(mocks.lookup).not.toHaveBeenCalled();

    vi.advanceTimersByTime(300);
    await nextTick();
    expect(mocks.lookup).toHaveBeenCalledTimes(1);
    expect(wrapper.find('[data-testid="gamelog-filter-clear"]').exists()).toBe(true);

    await wrapper.get('[data-testid="gamelog-filter-clear"]').trigger("click");
    expect(mocks.clearGameLogTableEntityFilters).toHaveBeenCalledTimes(1);
    expect(tableRef.value.creator).toBe("");
    expect(tableRef.value.participant).toBe("");

    await wrapper.get('[data-testid="gamelog-filter-participant"]').setValue("Alice");
    wrapper.unmount();
    vi.advanceTimersByTime(500);
    expect(mocks.lookup).toHaveBeenCalledTimes(2);
  });
});
