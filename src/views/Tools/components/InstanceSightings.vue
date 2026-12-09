<template>
  <DataTableLayout
    class="w-full max-w-full min-w-0 overflow-hidden"
    :table="table.table"
    :loading="isLoading"
    auto-height
    :page-sizes="pageSizes"
    :total-items="sightings.length"
    :on-page-size-change="resize"
    data-testid="instance-sightings"
  >
    <template #toolbar>
      <div class="flex min-w-0 flex-wrap items-center gap-2">
        <div class="flex flex-none items-center gap-2">
          <slot name="leading" />
        </div>
        <Select :model-value="filters.source || ALL" @update:model-value="pickSource">
          <SelectTrigger size="sm" class="w-28 shrink-0" data-testid="filter-source"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem :value="ALL">{{ t("view.tools.instance_log.source_all") }}</SelectItem>
              <SelectItem v-for="source in SIGHTING_SOURCES" :key="source" :value="source">{{ t(`view.tools.instance_log.source_${source}`) }}</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
        <Popover>
          <PopoverTrigger as-child>
            <Button variant="outline" size="sm" class="h-8 shrink-0 gap-1.5" data-testid="filter-panel">
              <ListFilter class="size-4" />
              {{ t("view.tools.instance_log.filters") }}
              <Badge v-if="panelFilterCount" variant="secondary" class="ml-0.5 h-4.5 min-w-4.5 rounded-full px-1 text-xs" data-testid="filter-count">
                {{ panelFilterCount }}
              </Badge>
            </Button>
          </PopoverTrigger>
          <PopoverContent class="w-auto p-3" side="bottom" align="end">
            <div class="flex flex-col gap-3">
              <div class="grid grid-cols-2 gap-2">
                <Field>
                  <FieldLabel>{{ t("view.tools.instance_log.host") }}</FieldLabel>
                  <InputGroupField
                    :model-value="creatorDisplay"
                    :maxlength="MAX_FILTER_LENGTH"
                    size="sm"
                    clearable
                    data-testid="filter-creator"
                    @update:model-value="handleCreatorInput"
                  />
                </Field>
                <Field>
                  <FieldLabel>{{ t("view.tools.instance_log.person") }}</FieldLabel>
                  <InputGroupField
                    :model-value="participantDisplay"
                    :maxlength="MAX_FILTER_LENGTH"
                    size="sm"
                    clearable
                    data-testid="filter-participant"
                    @update:model-value="handleParticipantInput"
                  />
                </Field>
              </div>
              <Field>
                <FieldLabel>{{ t("view.tools.instance_log.date") }}</FieldLabel>
                <RangeCalendar
                  :model-value="dateRange"
                  :locale="locale"
                  :max-value="todayDate"
                  :week-starts-on="weekStartsOn"
                  :is-date-unavailable="isDateUnavailable"
                  @update:model-value="pickDateRange"
                />
              </Field>
              <div class="flex justify-end">
                <Button variant="outline" size="sm" :disabled="!panelFilterCount" data-testid="filter-clear" @click="handleClearPanel">
                  {{ t("common.actions.clear") }}
                </Button>
              </div>
            </div>
          </PopoverContent>
        </Popover>
        <div class="ml-auto flex min-w-0 items-center gap-1.5">
          <InputGroupField
            v-model="filters.query"
            :maxlength="MAX_FILTER_LENGTH"
            :placeholder="t('view.tools.instance_log.search_placeholder')"
            size="sm"
            class="w-48 min-w-0 sm:w-56"
            clearable
            data-testid="filter-query"
          />
          <TooltipWrapper side="bottom" :content="t('view.tools.instance_log.refresh')">
            <Button
              class="shrink-0 rounded-full"
              size="icon-sm"
              variant="ghost"
              :aria-label="t('view.tools.instance_log.refresh')"
              :disabled="isLoading"
              data-testid="instance-log-refresh"
              @click="reload"
            >
              <Spinner v-if="isLoading" />
              <RefreshCw v-else />
            </Button>
          </TooltipWrapper>
        </div>
      </div>
    </template>
  </DataTableLayout>
</template>

<script setup lang="ts">
import { fromDate, getLocalTimeZone, today } from "@internationalized/date";
import dayjs from "dayjs";
import { ListFilter, RefreshCw } from "lucide-vue-next";
import type { DateRange } from "reka-ui";
import { computed, onActivated, onMounted, shallowRef, watch } from "vue";
import { toast } from "vue-sonner";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import Badge from "@/components/ui/badge/Badge.vue";
import Button from "@/components/ui/button/Button.vue";
import DataTableLayout from "@/components/ui/data-table/DataTableLayout.vue";
import Field from "@/components/ui/field/Field.vue";
import FieldLabel from "@/components/ui/field/FieldLabel.vue";
import InputGroupField from "@/components/ui/input-group/InputGroupField.vue";
import Popover from "@/components/ui/popover/Popover.vue";
import PopoverContent from "@/components/ui/popover/PopoverContent.vue";
import PopoverTrigger from "@/components/ui/popover/PopoverTrigger.vue";
import RangeCalendar from "@/components/ui/range-calendar/RangeCalendar.vue";
import Select from "@/components/ui/select/Select.vue";
import SelectContent from "@/components/ui/select/SelectContent.vue";
import SelectGroup from "@/components/ui/select/SelectGroup.vue";
import SelectItem from "@/components/ui/select/SelectItem.vue";
import SelectTrigger from "@/components/ui/select/SelectTrigger.vue";
import SelectValue from "@/components/ui/select/SelectValue.vue";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import TooltipWrapper from "@/components/ui/tooltip/TooltipWrapper.vue";
import { showGroupDialog } from "@/coordinators/group-dialog-coordinator";
import { lookupUser, showUserDialog } from "@/coordinators/user-coordinator";
import { useVrcxVueTable } from "@/lib/table/use-vrcx-vue-table";
import { MAX_FILTER_LENGTH, SIGHTING_SOURCES, asSightingSource, hasSightingFilters, readSightingFilters } from "@/shared/utils/instance-sightings";
import { useInstanceStore } from "@/stores/instance";
import { useAppearanceSettingsStore } from "@/stores/settings/appearance";
import { logError } from "@/stores/vrcx-messages";
import { useInstanceSightings } from "../composables/use-instance-sightings";
import { createSightingColumns, type CreatorFilterTarget } from "../sighting-columns.tsx";

defineOptions({ name: "InstanceSightings" });

const ALL = "all";
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const appearanceSettingsStore = useAppearanceSettingsStore();
const instanceStore = useInstanceStore();

function showLoadError(error: unknown) {
  logError(error);
  toast.error(t("view.tools.instance_log.load_failed"));
}

const {
  filters,
  creatorDisplay,
  participantDisplay,
  sightings,
  loadedFilters,
  isLoading,
  load,
  applyQuery,
  clearPanelFilters,
  setCreatorInput,
  setParticipantInput,
  setCreatorFilter,
} = useInstanceSightings(showLoadError);
const pageSizes = computed(() => appearanceSettingsStore.tablePageSizes);
const weekStartsOn = computed(() => appearanceSettingsStore.weekStartsOn);
const panelFilterCount = computed(
  () => [filters.value.dateFrom || filters.value.dateTo, filters.value.creator.trim(), filters.value.participant.trim()].filter(Boolean).length
);

const dateRange = shallowRef<DateRange | undefined>(undefined);
const calendarTimeZone = getLocalTimeZone();
const todayDate = today(calendarTimeZone);

type CalendarDateValue = { toDate: (timeZone: string) => Date };

function toNativeDate(dateValue: CalendarDateValue): Date {
  return dateValue.toDate(calendarTimeZone);
}

function toCalendarDate(value: string) {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  const match = DATE_ONLY_RE.exec(trimmed);
  const nativeDate = match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : new Date(trimmed);
  if (Number.isNaN(nativeDate.getTime())) {
    return undefined;
  }
  return fromDate(nativeDate, calendarTimeZone);
}

function syncDateRangeFromFilters() {
  if (!filters.value.dateFrom && !filters.value.dateTo) {
    dateRange.value = undefined;
    return;
  }
  dateRange.value = {
    start: toCalendarDate(filters.value.dateFrom),
    end: toCalendarDate(filters.value.dateTo),
  };
}

function isDateUnavailable(dateValue: CalendarDateValue): boolean {
  try {
    return toNativeDate(dateValue) > new Date();
  } catch {
    return true;
  }
}

function pickDateRange(range: DateRange | undefined) {
  dateRange.value = range;
  const startValue = range?.start;
  const endValue = range?.end;
  if (!startValue && !endValue) {
    filters.value.dateFrom = "";
    filters.value.dateTo = "";
    return;
  }
  if (!startValue || !endValue) {
    return;
  }
  filters.value.dateFrom = dayjs(toNativeDate(startValue)).startOf("day").toISOString();
  filters.value.dateTo = dayjs(toNativeDate(endValue)).endOf("day").toISOString();
}

function reload() {
  void load().catch(showLoadError);
}

function applyRouteFilters(): boolean {
  if (route.name !== "instance-browser" || !hasSightingFilters(readSightingFilters(route.query))) {
    return false;
  }
  applyQuery(route.query);
  void router.replace({ name: "instance-browser", query: { view: "sightings" } }).catch(logError);
  return true;
}

function pickSource(value: unknown) {
  filters.value.source = asSightingSource(value);
}

function handleCreatorInput(value: unknown) {
  setCreatorInput(typeof value === "string" ? value : "");
}

function handleParticipantInput(value: unknown) {
  setParticipantInput(typeof value === "string" ? value : "");
}

function handleClearPanel() {
  dateRange.value = undefined;
  clearPanelFilters();
}

function lookUpByName(displayName: string) {
  void lookupUser({ displayName }).catch(logError);
}

function filterByCreator(creator: CreatorFilterTarget) {
  setCreatorFilter(creator.id || creator.name, creator.name);
}

const table = useVrcxVueTable({
  persistKey: "instanceSightings",
  persistSorting: false,
  get data() {
    return sightings.value;
  },
  columns: createSightingColumns({
    onOpenUser: showUserDialog,
    onOpenGroup: showGroupDialog,
    onLookUp: lookUpByName,
    onFilterCreator: filterByCreator,
    onOpenInfo: (location) => instanceStore.showPreviousInstancesInfoDialog(location),
    getMatch: () => ({ query: loadedFilters.value.query, person: loadedFilters.value.participant }),
  }),
  getRowId: (row) => row.id,
  initialSorting: [],
  initialPagination: { pageIndex: 0, pageSize: appearanceSettingsStore.tablePageSize },
  tableOptions: { autoResetPageIndex: false },
});

function resize(size: number) {
  table.pagination.value = { ...table.pagination.value, pageIndex: 0, pageSize: size };
}

watch(
  [() => filters.value.dateFrom, () => filters.value.dateTo],
  () => {
    syncDateRangeFromFilters();
  },
  { immediate: true }
);

watch(
  filters,
  () => {
    table.pagination.value = { ...table.pagination.value, pageIndex: 0 };
  },
  { deep: true }
);

watch(
  () => loadedFilters.value.query,
  () => {
    table.sorting.value = [];
  }
);

watch(
  () => route.query,
  () => {
    if (applyRouteFilters()) {
      reload();
    }
  }
);

function refreshFromRoute() {
  applyRouteFilters();
  reload();
}

onMounted(refreshFromRoute);
onActivated(refreshFromRoute);
</script>
