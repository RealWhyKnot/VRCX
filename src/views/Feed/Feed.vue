<template>
  <div ref="feedRef" class="x-container feed x-container-auto-height">
    <DataTableLayout
      :table="table"
      :loading="feedTable.loading"
      auto-height
      :page-sizes="pageSizes"
      :total-items="totalItems"
      :on-page-size-change="handlePageSizeChange"
    >
      <template #toolbar>
        <LogTableToolbar v-model:search="feedTable.search" :search-placeholder="t('view.feed.search_placeholder')" @commit-search="lookupFeed">
          <template #leading>
            <Popover v-model:open="popoverOpen">
              <PopoverTrigger as-child>
                <Button variant="outline" size="sm" class="h-8 gap-1.5">
                  <ListFilter class="size-4" />
                  {{ t("view.my_avatars.filter") }}
                  <Badge v-if="activeFilterCount" variant="secondary" class="ml-0.5 h-4.5 min-w-4.5 rounded-full px-1 text-xs">
                    {{ activeFilterCount }}
                  </Badge>
                </Button>
              </PopoverTrigger>
              <PopoverContent class="w-auto" side="bottom" align="end">
                <RangeCalendar v-model="dateRange" :locale="locale" :max-value="todayDate" :number-of-months="2" :week-starts-on="weekStartsOn" />
                <div class="flex justify-end gap-2 mt-3">
                  <Button variant="outline" size="sm" @click="clearDateFilter">
                    {{ t("common.actions.clear") }}
                  </Button>
                  <Button size="sm" @click="applyDateFilter">
                    {{ t("common.actions.confirm") }}
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
            <FavoritesOnlyToggle :is-active="feedTable.vip" @update="setFavoritesOnly" />
          </template>
          <template #filters>
            <ToggleGroup
              type="multiple"
              variant="outline"
              size="sm"
              :model-value="activeFilterSelection"
              class="w-full justify-start flex-1"
              @update:model-value="handleFeedFilterChange"
            >
              <ToggleGroupItem value="All">
                {{ t("view.search.avatar.all") }}
              </ToggleGroupItem>
              <ToggleGroupItem v-for="type in feedFilterTypes" :key="type" :value="type">
                {{ t("view.feed.filters." + type) }}
              </ToggleGroupItem>
            </ToggleGroup>
          </template>
        </LogTableToolbar>
      </template>
    </DataTableLayout>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef } from "vue";
import { ListFilter } from "lucide-vue-next";
import { getLocalTimeZone, today } from "@internationalized/date";
import type { DateRange } from "reka-ui";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";

import dayjs from "dayjs";

import Popover from "../../components/ui/popover/Popover.vue";
import PopoverContent from "../../components/ui/popover/PopoverContent.vue";
import PopoverTrigger from "../../components/ui/popover/PopoverTrigger.vue";
import { useAppearanceSettingsStore } from "../../stores/settings/appearance";
import { useFeedStore } from "../../stores/feed";
import { logFailure } from "../../stores/log-failure";
import ToggleGroup from "../../components/ui/toggle-group/ToggleGroup.vue";
import ToggleGroupItem from "../../components/ui/toggle-group/ToggleGroupItem.vue";
import Badge from "../../components/ui/badge/Badge.vue";
import Button from "../../components/ui/button/Button.vue";
import DataTableLayout from "../../components/ui/data-table/DataTableLayout.vue";
import FavoritesOnlyToggle from "../../components/ui/data-table/FavoritesOnlyToggle.vue";
import LogTableToolbar from "../../components/ui/data-table/LogTableToolbar.vue";
import RangeCalendar from "../../components/ui/range-calendar/RangeCalendar.vue";
import { columns as baseColumns } from "./columns.tsx";
import { usePagedDataTable } from "../../composables/use-paged-data-table";
import { createTableRowIds } from "../../shared/utils/row-keys";

defineOptions({ name: "FeedView" });

const { feedTable, feedTableData } = storeToRefs(useFeedStore());
const { feedTableLookup } = useFeedStore();
const appearanceSettingsStore = useAppearanceSettingsStore();
const { weekStartsOn } = storeToRefs(appearanceSettingsStore);

const { t, locale } = useI18n();
const feedFilterTypes = ["GPS", "Online", "Offline", "Status", "Avatar", "Bio"];

const popoverOpen = ref(false);
const todayDate = today(getLocalTimeZone());
const dateRange = shallowRef<DateRange | null>(null);
const hasDateFilter = computed(() => !!(feedTable.value.dateFrom || feedTable.value.dateTo));
const activeFilterCount = computed(() => (hasDateFilter.value ? 1 : 0));

function applyDateFilter() {
  if (dateRange.value?.start) {
    const s = dateRange.value.start;
    feedTable.value.dateFrom = dayjs(`${s.year}-${s.month}-${s.day}`).startOf("day").toISOString();
  } else {
    feedTable.value.dateFrom = "";
  }
  if (dateRange.value?.end) {
    const e = dateRange.value.end;
    feedTable.value.dateTo = dayjs(`${e.year}-${e.month}-${e.day}`).endOf("day").toISOString();
  } else {
    feedTable.value.dateTo = "";
  }
  popoverOpen.value = false;
  lookupFeed();
}

function clearDateFilter() {
  dateRange.value = null;
  feedTable.value.dateFrom = "";
  feedTable.value.dateTo = "";
  popoverOpen.value = false;
  lookupFeed();
}

function lookupFeed() {
  void feedTableLookup().catch(logFailure("Failed to look up feed table:"));
}

function setFavoritesOnly(isActive: boolean) {
  feedTable.value.vip = isActive;
  lookupFeed();
}

const getFeedRowId = createTableRowIds();

const { table, pageSizes, totalItems, handlePageSizeChange } = usePagedDataTable(
  {
    get data() {
      return feedTableData.value;
    },
    persistKey: "feed",
    columns: baseColumns,
    getRowId: getFeedRowId,
    enableExpanded: true,
    getRowCanExpand: () => true,
    initialSorting: [],
    initialExpanded: {},
    tableOptions: {
      autoResetExpanded: false,
      autoResetPageIndex: false,
    },
  },
  { isClampedToMaxTableSize: true }
);

const activeFilterSelection = computed(() => {
  const filter = feedTable.value.filter;
  if (!Array.isArray(filter) || filter.length === 0) {
    return ["All"];
  }
  return filter;
});

function handleFeedFilterChange(value: unknown) {
  const selected = Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  const wasAll = activeFilterSelection.value.includes("All");
  const hasAll = selected.includes("All");
  const types = selected.filter((v) => v !== "All");

  if (hasAll && !wasAll) {
    feedTable.value.filter = [];
  } else if (wasAll && types.length) {
    feedTable.value.filter = types;
  } else {
    feedTable.value.filter = types.length === feedFilterTypes.length ? [] : types.length ? types : [];
  }
  lookupFeed();
}
</script>

<style scoped>
.feed :deep(.x-text-removed) {
  text-decoration: line-through;
  color: var(--color-feed-removed-text);
  background-color: var(--color-feed-removed-bg);
  padding: 2px;
  border-radius: 4px;
}

.feed :deep(.x-text-added) {
  color: var(--color-feed-added-text);
  background-color: var(--color-feed-added-bg);
  padding: 2px;
  border-radius: 4px;
}
</style>
