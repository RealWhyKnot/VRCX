import { describe, expect, test, vi } from "vitest";
import { shallowMount } from "@vue/test-utils";
import { CalendarDate } from "@internationalized/date";
import { ref } from "vue";
import Popover from "../../../../src/components/ui/popover/Popover.vue";
import RangeCalendar from "../../../../src/components/ui/range-calendar/RangeCalendar.vue";
import type { GroupMemberModerationLogsTable } from "../../../../src/stores/group-types";
import type { ModerationLogRow } from "../../../../src/components/dialogs/GroupDialog/group-moderation-types";

vi.mock("pinia", async (i) => ({ ...(await i<Record<string, unknown>>()), storeToRefs: (s: unknown) => s }));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (k: string) => k, locale: ref("en") }) }));
vi.mock("@/stores/settings/appearance", () => ({ useAppearanceSettingsStore: () => ({ weekStartsOn: ref(0) }) }));
vi.mock("@/coordinators/date-coordinator", () => ({ formatDateFilter: (v: unknown) => String(v) }));
vi.mock("@/lib/table/use-vrcx-vue-table", () => ({
  useVrcxVueTable: () => ({ table: { getFilteredRowModel: () => ({ rows: [] }) } }),
}));
vi.mock("../../../../src/components/dialogs/GroupDialog/group-member-moderation-logs-columns.tsx", () => ({ createColumns: () => [] }));

import GroupModerationLogsTab from "../../../../src/components/dialogs/GroupDialog/GroupModerationLogsTab.vue";

function mountTab(tableData: GroupMemberModerationLogsTable<ModerationLogRow>) {
  return shallowMount(GroupModerationLogsTab, {
    props: { tableData, pageSizes: [15], columnContext: { onShowUser: vi.fn() }, handlePageChange: vi.fn() },
    global: {
      stubs: {
        Button: { emits: ["click"], template: "<button @click=\"$emit('click')\"><slot /></button>" },
        Popover: { emits: ["update:open"], template: "<div><slot /></div>" },
        PopoverTrigger: { template: "<div><slot /></div>" },
        PopoverContent: { template: "<div><slot /></div>" },
        RangeCalendar: { emits: ["update:modelValue"], template: "<div />" },
        Badge: { template: "<span><slot /></span>" },
        DropdownMenu: { template: "<div><slot /></div>" },
        DropdownMenuContent: { template: "<div><slot /></div>" },
        DropdownMenuItem: {
          emits: ["click"],
          template: '<div class="dropdown-item" @click="$emit(\'click\')"><slot /></div>',
        },
        DataTableLayout: {
          template: `<div>
            <slot name="row-context-menu" :row="{ original: { actorId: 'usr_5', actorDisplayName: 'Dave' } }" />
            <slot name="row-context-menu" :row="{ original: { actorId: null, actorDisplayName: '' } }" />
          </div>`,
        },
        ContextMenuContent: { template: "<div><slot /></div>" },
        ContextMenuItem: {
          props: ["disabled"],
          emits: ["click"],
          template: '<div class="context-item" :data-disabled="disabled" @click="$emit(\'click\')"><slot /></div>',
        },
      },
    },
  });
}

function createTableData(): GroupMemberModerationLogsTable<ModerationLogRow> {
  return {
    data: [],
    pageSize: 15,
    pageIndex: 0,
    filters: [{ prop: ["description"], value: "" }],
    eventTypes: [],
    startDate: "",
    endDate: "",
    targetIds: ["usr_1"],
    targetDisplayName: "Bob",
    actorIds: ["usr_2"],
    actorDisplayName: "Mod",
    requestId: 0,
  };
}

function findConfirmButton(wrapper: ReturnType<typeof mountTab>) {
  const button = wrapper.findAll("button").find((b) => b.text() === "common.actions.confirm");
  if (!button) {
    throw new Error("confirm button not found");
  }
  return button;
}

describe("GroupModerationLogsTab.vue", () => {
  test("confirming a date range stores the local start and end of those days", async () => {
    const tableData = createTableData();
    const wrapper = mountTab(tableData);

    wrapper.findComponent(RangeCalendar).vm.$emit("update:modelValue", {
      start: new CalendarDate(2026, 3, 5),
      end: new CalendarDate(2026, 3, 7),
    });
    await findConfirmButton(wrapper).trigger("click");

    expect(new Date(tableData.startDate)).toEqual(new Date(2026, 2, 5, 0, 0, 0, 0));
    expect(new Date(tableData.endDate)).toEqual(new Date(2026, 2, 7, 23, 59, 59, 999));
    expect(wrapper.emitted("refresh")).toHaveLength(1);
  });

  test("opening the date popover loads the stored range, so confirming keeps it", async () => {
    const tableData = createTableData();
    tableData.startDate = new Date(2026, 2, 5).toISOString();
    tableData.endDate = new Date(2026, 2, 7, 23, 59, 59, 999).toISOString();
    const wrapper = mountTab(tableData);

    wrapper.findComponent(Popover).vm.$emit("update:open", true);
    await wrapper.vm.$nextTick();
    await findConfirmButton(wrapper).trigger("click");

    expect(new Date(tableData.startDate)).toEqual(new Date(2026, 2, 5, 0, 0, 0, 0));
    expect(new Date(tableData.endDate)).toEqual(new Date(2026, 2, 7, 23, 59, 59, 999));
  });

  test("clearing the user filter empties it and refreshes", async () => {
    const tableData = createTableData();
    const wrapper = mountTab(tableData);

    await wrapper.find('[aria-label="dialog.group_member_moderation.clear_user_filter"]').trigger("click");

    expect(tableData.targetIds).toEqual([]);
    expect(tableData.targetDisplayName).toBe("");
    expect(wrapper.emitted("refresh")).toHaveLength(1);
  });

  test("clearing the moderator filter empties it and refreshes", async () => {
    const tableData = createTableData();
    const wrapper = mountTab(tableData);

    await wrapper.find('[aria-label="dialog.group_member_moderation.clear_moderator_filter"]').trigger("click");

    expect(tableData.actorIds).toEqual([]);
    expect(tableData.actorDisplayName).toBe("");
    expect(wrapper.emitted("refresh")).toHaveLength(1);
  });

  test("the moderator picker lists each loaded actor once and filters by the picked one", async () => {
    const tableData = createTableData();
    tableData.actorIds = [];
    const rows: unknown[] = [
      { id: "a", actorId: "usr_3", actorDisplayName: "Alice" },
      { id: "b", actorId: "usr_3", actorDisplayName: "Alice" },
      { id: "c", actorId: "usr_4", actorDisplayName: "Carol" },
      { id: "d", actorId: "", actorDisplayName: "" },
    ];
    Object.assign(tableData, { data: rows });
    const wrapper = mountTab(tableData);

    const items = wrapper.findAll(".dropdown-item");
    expect(items.map((i) => i.text())).toEqual(["Alice", "Carol"]);
    const carolItem = items.at(1);
    if (!carolItem) {
      throw new Error("Carol item not found");
    }
    await carolItem.trigger("click");

    expect(tableData.actorIds).toEqual(["usr_4"]);
    expect(tableData.actorDisplayName).toBe("Carol");
    expect(wrapper.emitted("refresh")).toHaveLength(1);
  });

  test("the row menu filters by that row actor and is disabled without one", async () => {
    const tableData = createTableData();
    tableData.actorIds = [];
    const wrapper = mountTab(tableData);

    const items = wrapper.findAll(".context-item");
    expect(items.map((i) => i.attributes("data-disabled"))).toEqual(["false", "true"]);
    const firstItem = items.at(0);
    if (!firstItem) {
      throw new Error("Context item not found");
    }
    await firstItem.trigger("click");

    expect(tableData.actorIds).toEqual(["usr_5"]);
    expect(tableData.actorDisplayName).toBe("Dave");
    expect(wrapper.emitted("refresh")).toHaveLength(1);
  });
});
