import { beforeEach, describe, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, h, nextTick, ref } from "vue";
import { DialogRoot, TooltipProvider } from "reka-ui";

const mocks = vi.hoisted(() => ({
  getLocationSightingSummary: vi.fn(),
  getPlayersFromInstance: vi.fn(),
  getSightingPeopleFromInstance: vi.fn(),
  getPlayerDetailFromInstance: vi.fn(),
  lookupUser: vi.fn(),
  logError: vi.fn(),
}));

const dialogState = ref({
  visible: false,
  instanceId: "wrld_a:1",
  lastId: "",
});
const tableState = ref({
  pageSize: 10,
  pageIndex: 0,
  search: "",
  sortBy: [],
});
const stringComparer = ref(new Intl.Collator("en"));

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("@/plugins/i18n", () => ({ i18n: { global: { t: (key: string) => key } } }));
vi.mock("../../../src/plugins/i18n", () => ({ i18n: { global: { t: (key: string) => key } } }));
vi.mock("@/components/Location.vue", () => ({
  default: (props: { location?: string }) => h("span", { "data-location": props.location }, props.location),
}));
vi.mock("../../../src/stores/instance", () => ({
  useInstanceStore: () => ({
    previousInstancesInfoDialog: dialogState,
    previousInstancesInfoState: tableState,
  }),
}));
vi.mock("../../../src/stores/gameLog", () => ({
  useGameLogStore: () => ({
    gameLogIsFriend: () => false,
    gameLogIsFavorite: () => false,
  }),
}));
vi.mock("../../../src/stores/search", () => ({
  useSearchStore: () => ({
    stringComparer,
  }),
}));
vi.mock("../../../src/services/database", () => ({
  database: {
    getLocationSightingSummary: mocks.getLocationSightingSummary,
    getPlayersFromInstance: mocks.getPlayersFromInstance,
    getSightingPeopleFromInstance: mocks.getSightingPeopleFromInstance,
    getPlayerDetailFromInstance: mocks.getPlayerDetailFromInstance,
  },
}));
vi.mock("../../../src/coordinators/user-coordinator", () => ({ lookupUser: mocks.lookupUser }));
vi.mock("../../../src/coordinators/date-coordinator", () => ({ formatDateFilter: (value: string) => value }));
vi.mock("../../../src/stores/vrcx-messages", () => ({ logError: mocks.logError }));
vi.mock("@/stores/settings/appearance", () => ({
  useAppearanceSettingsStore: () => ({
    isDataTableStriped: ref(false),
  }),
}));
vi.mock("../../../src/components/dialogs/PreviousInstancesDialog/PreviousInstancesInfoChart.vue", () => ({
  default: { template: "<div />" },
}));

import PreviousInstancesInfoDialog from "../../../src/components/dialogs/PreviousInstancesDialog/PreviousInstancesInfoDialog.vue";

function mountDialog() {
  const Host = defineComponent({
    render: () =>
      h(TooltipProvider, null, {
        default: () =>
          h(
            DialogRoot,
            { open: true },
            {
              default: () => h(PreviousInstancesInfoDialog),
            }
          ),
      }),
  });
  return mount(Host, { attachTo: document.body });
}

describe("PreviousInstancesInfoDialog.vue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    dialogState.value = { visible: true, instanceId: "wrld_a:1", lastId: "" };
    tableState.value = { pageSize: 10, pageIndex: 0, search: "", sortBy: [] };
    mocks.getLocationSightingSummary.mockResolvedValue({ count: 0, peakUsers: 0, capacity: 0, lastAt: "" });
    mocks.getPlayersFromInstance.mockResolvedValue(
      new Map([
        [
          "usr_ann",
          {
            created_at: "2026-11-12T10:00:00.000Z",
            displayName: "Ann",
            userId: "usr_ann",
            time: 60000,
            count: 1,
          },
        ],
      ])
    );
  });

  test("keeps visited rows and clears loading when sightings lookup fails", async () => {
    mocks.getSightingPeopleFromInstance.mockRejectedValue(new Error("sightings failed"));
    const wrapper = mountDialog();
    await nextTick();
    await flushPromises();

    expect(mocks.logError).toHaveBeenCalledTimes(1);
    expect(wrapper.text()).toContain("Ann");
    expect(wrapper.find(".animate-spin").exists()).toBe(false);
    wrapper.unmount();
  });

  test("clears loading even when getPlayersFromInstance fails", async () => {
    mocks.getPlayersFromInstance.mockRejectedValue(new Error("db locked"));
    mocks.getSightingPeopleFromInstance.mockResolvedValue([]);
    const wrapper = mountDialog();
    await nextTick();
    await flushPromises();

    expect(mocks.logError).toHaveBeenCalledTimes(1);
    expect(wrapper.find(".animate-spin").exists()).toBe(false);
    wrapper.unmount();
  });

  test("shares one compact toolbar across table and chart views without inline maxHeight style", async () => {
    mocks.getSightingPeopleFromInstance.mockResolvedValue([]);
    mocks.getPlayerDetailFromInstance.mockResolvedValue([]);
    const wrapper = mountDialog();
    await nextTick();
    await flushPromises();

    expect(wrapper.findAll('[data-testid="previous-instances-info-toolbar"]')).toHaveLength(1);
    expect(wrapper.get('[data-slot="toggle-group"]').attributes("data-size")).toBe("sm");
    expect(wrapper.find('[data-testid="previous-instances-info-search"]').exists()).toBe(true);
    expect(wrapper.html()).not.toContain("max-height: 100%");

    await wrapper.get('button[value="chart"]').trigger("click");
    await flushPromises();

    expect(wrapper.findAll('[data-testid="previous-instances-info-toolbar"]')).toHaveLength(1);
    expect(wrapper.find('[data-testid="previous-instances-info-search"]').exists()).toBe(false);
    wrapper.unmount();
  });
});
