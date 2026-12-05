<template>
  <div class="flex h-full min-h-0 flex-col gap-2">
    <div class="flex items-center gap-2">
      <Button class="rounded-full" variant="outline" size="icon-sm" :disabled="loading" @click="emit('refresh')">
        <Spinner v-if="loading" />
        <RefreshCw v-else />
      </Button>
      <span class="text-sm tabular-nums shrink-0">{{ tableData.data.length }}</span>
      <Select :model-value="tableData.eventTypes" multiple @update:model-value="updateEventTypes">
        <SelectTrigger size="sm" class="w-64 shrink-0">
          <SelectValue :placeholder="t('dialog.group_member_moderation.filter_type')" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem v-for="type in auditLogTypes" :key="type" :value="type">
            {{ getAuditLogTypeName(type) }}
          </SelectItem>
        </SelectContent>
      </Select>
      <Popover v-model:open="datePopoverOpen">
        <PopoverTrigger as-child>
          <Button variant="outline" size="sm" class="h-8 shrink-0 gap-1.5" :disabled="loading">
            <CalendarRange class="size-4" />
            {{ t("dialog.group_member_moderation.date_range") }}
            <Badge v-if="tableData.startDate || tableData.endDate" variant="secondary" class="ml-0.5 h-4.5 min-w-4.5 rounded-full px-1 text-xs"> 1 </Badge>
          </Button>
        </PopoverTrigger>
        <PopoverContent class="w-auto" side="bottom" align="end">
          <RangeCalendar
            v-model="dateRange"
            v-model:placeholder="calendarPlaceholder"
            :locale="locale"
            :min-value="minDate"
            :max-value="todayDate"
            :number-of-months="2"
            :week-starts-on="weekStartsOn"
          />
          <div class="flex items-center gap-2 mt-3">
            <TooltipWrapper side="top" :content="t('dialog.group_member_moderation.date_range_limit')">
              <Info class="size-4 text-muted-foreground" />
            </TooltipWrapper>
            <span class="text-sm tabular-nums">{{ selectedRangeText }}</span>
            <Button variant="outline" class="ml-auto" size="sm" @click="clearDateFilter">
              {{ t("common.actions.clear") }}
            </Button>
            <Button size="sm" @click="applyDateFilter">
              {{ t("common.actions.confirm") }}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      <DropdownMenu v-if="!tableData.actorIds.length">
        <DropdownMenuTrigger as-child :disabled="loading || !actors.length">
          <Button size="sm" variant="outline" class="shrink-0" :disabled="loading || !actors.length" @click.stop>
            {{ t("dialog.group_member_moderation.moderator") }}
            <ArrowDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem v-for="actor in actors" :key="actor.actorId" @click="setActor(actor.actorId, actor.actorDisplayName)">
            {{ actor.actorDisplayName }}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Badge v-if="tableData.targetIds.length" variant="secondary" class="h-8 shrink-0 gap-1">
        {{ tableData.targetDisplayName }}
        <button type="button" :disabled="loading" :aria-label="t('dialog.group_member_moderation.clear_user_filter')" @click="clearTargetUser">
          <X class="size-3" />
        </button>
      </Badge>
      <Badge v-if="tableData.actorIds.length" variant="secondary" class="h-8 shrink-0 gap-1">
        {{ t("dialog.group_member_moderation.moderator_filter", { name: tableData.actorDisplayName }) }}
        <button type="button" :disabled="loading" :aria-label="t('dialog.group_member_moderation.clear_moderator_filter')" @click="clearActor">
          <X class="size-3" />
        </button>
      </Badge>
      <InputGroupField v-model="searchText" clearable size="sm" class="flex-1" :placeholder="t('dialog.group.members.search')" />
      <Button size="sm" variant="outline" @click="emit('export')">{{ t("dialog.group_member_moderation.export_logs") }}</Button>
    </div>
    <DataTableLayout auto-height :table="tanstackTable" :loading="loading" :page-sizes="pageSizes" :total-items="totalItems" :on-page-change="handlePageChange">
      <template #row-context-menu="{ row }">
        <ContextMenuContent class="z-12000">
          <ContextMenuItem :disabled="!row.original.actorId" @click="setActor(row.original.actorId, row.original.actorDisplayName)">
            <UserSearch class="size-4" />
            {{ t("dialog.group_member_moderation.show_moderator_actions") }}
          </ContextMenuItem>
        </ContextMenuContent>
      </template>
    </DataTableLayout>
  </div>
</template>

<script setup lang="ts">
import { ArrowDown, CalendarRange, Info, RefreshCw, UserSearch, X } from "lucide-vue-next";
import { computed, ref, shallowRef, watch } from "vue";
import { getLocalTimeZone, parseDate, today } from "@internationalized/date";
import type { DateRange, DateValue } from "reka-ui";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";
import Badge from "@/components/ui/badge/Badge.vue";
import Button from "@/components/ui/button/Button.vue";
import ContextMenuContent from "@/components/ui/context-menu/ContextMenuContent.vue";
import ContextMenuItem from "@/components/ui/context-menu/ContextMenuItem.vue";
import DropdownMenu from "@/components/ui/dropdown-menu/DropdownMenu.vue";
import DropdownMenuContent from "@/components/ui/dropdown-menu/DropdownMenuContent.vue";
import DropdownMenuItem from "@/components/ui/dropdown-menu/DropdownMenuItem.vue";
import DropdownMenuTrigger from "@/components/ui/dropdown-menu/DropdownMenuTrigger.vue";
import Popover from "@/components/ui/popover/Popover.vue";
import PopoverContent from "@/components/ui/popover/PopoverContent.vue";
import PopoverTrigger from "@/components/ui/popover/PopoverTrigger.vue";
import RangeCalendar from "@/components/ui/range-calendar/RangeCalendar.vue";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import TooltipWrapper from "@/components/ui/tooltip/TooltipWrapper.vue";
import InputGroupField from "@/components/ui/input-group/InputGroupField.vue";
import Select from "@/components/ui/select/Select.vue";
import SelectContent from "@/components/ui/select/SelectContent.vue";
import SelectItem from "@/components/ui/select/SelectItem.vue";
import SelectTrigger from "@/components/ui/select/SelectTrigger.vue";
import SelectValue from "@/components/ui/select/SelectValue.vue";
import DataTableLayout from "@/components/ui/data-table/DataTableLayout.vue";
import { formatDateFilter } from "@/coordinators/date-coordinator";
import { useAppearanceSettingsStore } from "@/stores/settings/appearance";
import type { GroupMemberModerationLogsTable } from "../../../stores/group-types";
import { AUDIT_LOG_MAX_DAYS, getAuditLogTypeName } from "./group-moderation-utils";
import { createColumns, type GroupLogsColumnContext } from "./group-member-moderation-logs-columns.tsx";
import type { ModerationLogRow } from "./group-moderation-types";
import { useGroupTableSearch } from "./use-group-table-search";
import { useVrcxVueTable } from "@/lib/table/use-vrcx-vue-table";

import dayjs from "dayjs";

const props = withDefaults(
  defineProps<{
    loading?: boolean;
    tableData: GroupMemberModerationLogsTable<ModerationLogRow>;
    auditLogTypes?: string[];
    pageSizes: number[];
    columnContext: GroupLogsColumnContext;
    handlePageChange: (page: number) => void;
  }>(),
  {
    loading: false,
    auditLogTypes: () => [],
  }
);

const emit = defineEmits<{
  refresh: [];
  export: [];
}>();

const { t, locale } = useI18n();
const { weekStartsOn } = storeToRefs(useAppearanceSettingsStore());

const datePopoverOpen = ref(false);
const todayDate = today(getLocalTimeZone());
const minDate = todayDate.subtract({ days: AUDIT_LOG_MAX_DAYS });
const dateRange = shallowRef<DateRange>({ start: undefined, end: undefined });
const calendarPlaceholder = shallowRef<DateValue>(todayDate);

watch(datePopoverOpen, (isOpen) => {
  if (isOpen) {
    const { startDate, endDate } = props.tableData;
    const end = endDate ? parseDate(dayjs(endDate).format("YYYY-MM-DD")) : undefined;
    dateRange.value = {
      start: startDate ? parseDate(dayjs(startDate).format("YYYY-MM-DD")) : undefined,
      end,
    };
    calendarPlaceholder.value = (end ?? todayDate).subtract({ months: 1 });
  }
});

function updateEventTypes(value: unknown) {
  const tableData = props.tableData;
  tableData.eventTypes = Array.isArray(value) ? value.map(String) : [];
}

const selectedRangeText = computed(() => {
  const { start, end } = dateRange.value;
  if (!start && !end) {
    return t("dialog.group_member_moderation.date_range_none");
  }
  const format = (date: DateValue | undefined) => (date ? formatDateFilter(date.toDate(getLocalTimeZone()).getTime(), "date") : "…");
  return `${format(start)} \u2013 ${format(end)}`;
});

function applyDateFilter() {
  const s = dateRange.value.start;
  const e = dateRange.value.end;
  const tableData = props.tableData;
  tableData.startDate = s ? dayjs(`${s.year}-${s.month}-${s.day}`).startOf("day").toISOString() : "";
  tableData.endDate = e ? dayjs(`${e.year}-${e.month}-${e.day}`).endOf("day").toISOString() : "";
  datePopoverOpen.value = false;
  emit("refresh");
}

function clearDateFilter() {
  const tableData = props.tableData;
  tableData.startDate = "";
  tableData.endDate = "";
  datePopoverOpen.value = false;
  emit("refresh");
}

function clearTargetUser() {
  const tableData = props.tableData;
  tableData.targetIds = [];
  tableData.targetDisplayName = "";
  emit("refresh");
}

function setActor(id: string, name: string) {
  const tableData = props.tableData;
  tableData.actorIds = [id];
  tableData.actorDisplayName = name;
  emit("refresh");
}

function clearActor() {
  const tableData = props.tableData;
  tableData.actorIds = [];
  tableData.actorDisplayName = "";
  emit("refresh");
}

const actors = computed(() => {
  const byId = new Map<string, ModerationLogRow>();
  for (const row of props.tableData.data) {
    if (row.actorId && !byId.has(row.actorId)) {
      byId.set(row.actorId, row);
    }
  }
  return [...byId.values()];
});

const { searchText, searchQuery } = useGroupTableSearch(() => props.tableData.filters);

const filteredRows = computed(() => {
  const rows = props.tableData.data;
  const q = searchQuery.value;
  if (!q) {
    return rows;
  }
  return rows.filter((r) => (r.description ?? "").toLowerCase().includes(q));
});

const columns = computed(() => createColumns(props.columnContext));

const { table: tanstackTable } = useVrcxVueTable({
  persistKey: "group-moderation:logs",
  get data() {
    return filteredRows.value;
  },
  columns,
  getRowId: (row) => row.id,
  initialPagination: { pageIndex: props.tableData.pageIndex, pageSize: props.tableData.pageSize },
  tableOptions: {
    autoResetPageIndex: false,
  },
});

const totalItems = computed(() => tanstackTable.getFilteredRowModel().rows.length);
</script>
