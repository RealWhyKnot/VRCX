<template>
  <DataTableLayout
    class="w-full max-w-full min-w-0 overflow-hidden"
    :table="table.table"
    :loading="isLoading"
    auto-height
    :page-sizes="pageSizes"
    :total-items="sightings.length"
    :on-page-size-change="resize"
    data-testid="gamelog-sightings"
  >
    <template #toolbar>
      <LogTableToolbar>
        <template #leading>
          <slot name="leading" />
          <Popover v-model:open="datePopoverOpen">
            <PopoverTrigger as-child>
              <Button
                variant="outline"
                size="sm"
                class="h-8 shrink-0 gap-1.5"
                :class="hasDateFilter && 'bg-accent text-accent-foreground'"
                :aria-label="t('view.tools.group.calendar')"
                data-testid="filter-date-range"
              >
                <CalendarRange class="size-4" />
                <Badge v-if="hasDateFilter" variant="secondary" class="ml-0.5 h-4.5 min-w-4.5 rounded-full px-1 text-xs"> 1 </Badge>
              </Button>
            </PopoverTrigger>
            <PopoverContent class="w-auto" side="bottom" align="start">
              <RangeCalendar
                v-model="dateRange"
                :locale="locale"
                :max-value="todayDate"
                :number-of-months="2"
                :week-starts-on="weekStartsOn"
                :is-date-unavailable="isDateUnavailable"
              />
              <div class="mt-3 flex justify-end gap-2">
                <Button variant="outline" size="sm" data-testid="filter-date-clear" @click="handleClearDateRange">
                  {{ t("common.actions.clear") }}
                </Button>
                <Button size="sm" data-testid="filter-date-apply" @click="handleApplyDateRange">
                  {{ t("common.actions.confirm") }}
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        </template>
        <template #filters>
          <InputGroupField
            :model-value="creatorInputValue"
            :maxlength="MAX_FILTER_LENGTH"
            :placeholder="t('view.tools.instance_log.creator_placeholder')"
            size="sm"
            class="w-32 max-w-full min-w-0 shrink-0"
            clearable
            data-testid="filter-creator"
            @update:model-value="handleCreatorInput"
          />
          <InputGroupField
            :model-value="participantInputValue"
            :maxlength="MAX_FILTER_LENGTH"
            :placeholder="t('view.tools.instance_log.participant_placeholder')"
            size="sm"
            class="w-32 max-w-full min-w-0 shrink-0"
            clearable
            data-testid="filter-participant"
            @update:model-value="handleParticipantInput"
          />
          <Select :model-value="filters.source || ALL" @update:model-value="pickSource">
            <SelectTrigger size="sm" class="w-32 shrink-0" data-testid="filter-source"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem :value="ALL">{{ t("view.tools.instance_log.source_all") }}</SelectItem>
                <SelectItem v-for="source in SIGHTING_SOURCES" :key="source" :value="source">{{ t(`view.tools.instance_log.source_${source}`) }}</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <Button v-if="isFiltered" variant="ghost" size="sm" data-testid="filter-clear" @click="handleClearFilters">
            <X class="size-4" />
            {{ t("view.tools.instance_log.clear_filters") }}
          </Button>
        </template>
        <template #search>
          <InputGroupField
            v-model="filters.query"
            :maxlength="MAX_FILTER_LENGTH"
            :placeholder="t('view.tools.instance_log.search_placeholder')"
            size="sm"
            class="min-w-32 max-w-full flex-1"
            clearable
            data-testid="filter-query"
          />
        </template>
        <template #actions>
          <TooltipWrapper side="bottom" :content="t('view.tools.instance_log.refresh')">
            <Button
              class="rounded-full"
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
        </template>
      </LogTableToolbar>
    </template>
  </DataTableLayout>
</template>

<script setup lang="ts">
import { fromDate, getLocalTimeZone, today } from "@internationalized/date";
import dayjs from "dayjs";
import { CalendarRange, RefreshCw, X } from "lucide-vue-next";
import type { DateRange } from "reka-ui";
import { computed, onActivated, onMounted, ref, shallowRef, unref, watch } from "vue";
import { toast } from "vue-sonner";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import Badge from "@/components/ui/badge/Badge.vue";
import Button from "@/components/ui/button/Button.vue";
import DataTableLayout from "@/components/ui/data-table/DataTableLayout.vue";
import LogTableToolbar from "@/components/ui/data-table/LogTableToolbar.vue";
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
import { useGameLogStore } from "@/stores/gameLog";
import { useInstanceStore } from "@/stores/instance";
import { useAppearanceSettingsStore } from "@/stores/settings/appearance";
import { logError } from "@/stores/vrcx-messages";
import { sightingsRouteQueryKey, useInstanceLog } from "../composables/use-instance-log";
import { createSightingColumns, type CreatorFilterTarget } from "../sighting-columns.tsx";

defineOptions({ name: "GameLogSightings" });

const ALL = "all";
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const appearanceSettingsStore = useAppearanceSettingsStore();
const gameLogStore = useGameLogStore();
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
  isLoading,
  isFiltered,
  load,
  applyQuery,
  clearFilters,
  setCreatorInput,
  setParticipantInput,
  setCreatorFilter,
} = useInstanceLog(showLoadError);
const pageSizes = computed(() => appearanceSettingsStore.tablePageSizes);
const weekStartsOn = computed(() => appearanceSettingsStore.weekStartsOn);
const hasDateFilter = computed(() => Boolean(filters.value.dateFrom || filters.value.dateTo));
const creatorInputValue = computed(() => unref(creatorDisplay.value));
const participantInputValue = computed(() => unref(participantDisplay.value));

const datePopoverOpen = ref(false);
const dateRange = shallowRef<DateRange | null>(null);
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
    dateRange.value = null;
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

function handleApplyDateRange() {
  const range = dateRange.value;
  const startValue = range?.start ?? range?.end;
  const endValue = range?.end ?? range?.start;
  if (!startValue || !endValue) {
    filters.value.dateFrom = "";
    filters.value.dateTo = "";
    datePopoverOpen.value = false;
    reload();
    return;
  }
  const start = toNativeDate(startValue);
  const end = toNativeDate(endValue);
  filters.value.dateFrom = dayjs(start).startOf("day").toISOString();
  filters.value.dateTo = dayjs(end).endOf("day").toISOString();
  datePopoverOpen.value = false;
  reload();
}

function handleClearDateRange() {
  dateRange.value = null;
  filters.value.dateFrom = "";
  filters.value.dateTo = "";
  datePopoverOpen.value = false;
  reload();
}

function reload() {
  void load().catch(showLoadError);
}

function applyRouteFilters(): boolean {
  if (route.name !== "game-log") {
    return false;
  }
  if (!hasSightingFilters(readSightingFilters(route.query))) {
    gameLogStore.resetAppliedSightingsRoute();
    return false;
  }
  const routeKey = sightingsRouteQueryKey(route.query);
  if (gameLogStore.isSightingsRouteApplied(routeKey)) {
    return false;
  }
  applyQuery(route.query);
  gameLogStore.markSightingsRouteApplied(routeKey);
  void router.replace({ name: "game-log" }).catch(logError);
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

function handleClearFilters() {
  dateRange.value = null;
  clearFilters();
}

function lookUpByName(displayName: string) {
  void lookupUser({ displayName }).catch(logError);
}

function filterByCreator(creator: CreatorFilterTarget) {
  setCreatorFilter(creator.id || creator.name, creator.name);
}

const table = useVrcxVueTable({
  persistKey: "peopleSeen",
  get data() {
    return sightings.value;
  },
  columns: createSightingColumns({
    onOpenUser: showUserDialog,
    onOpenGroup: showGroupDialog,
    onLookUp: lookUpByName,
    onFilterCreator: filterByCreator,
    onOpenInfo: (location) => instanceStore.showPreviousInstancesInfoDialog(location),
  }),
  getRowId: (row) => row.id,
  initialSorting: [{ id: "at", desc: true }],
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
