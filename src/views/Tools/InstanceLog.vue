<template>
  <div class="x-container x-container-auto-height">
    <DataTableLayout
      :table="table.table"
      :loading="isLoading"
      auto-height
      :page-sizes="pageSizes"
      :total-items="sightings.length"
      :on-page-size-change="resize"
    >
      <template #toolbar>
        <div class="mb-2 ml-2 flex min-w-0 flex-col gap-2">
          <div class="flex min-w-0 items-center gap-2">
            <Button variant="ghost" size="sm" class="mr-3" @click="goBack">
              <ArrowLeft />
              {{ t("nav_tooltip.tools") }}
            </Button>
            <span class="header">{{ t("view.tools.instance_log.title") }}</span>
            <TooltipWrapper side="bottom" :content="t('view.tools.instance_log.refresh')">
              <Button
                class="ml-auto shrink-0 rounded-full"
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
          <div class="flex min-w-0 flex-wrap items-center gap-2" data-testid="instance-log-filters">
            <InputGroupField
              v-model="filters.query"
              :maxlength="MAX_FILTER_LENGTH"
              :placeholder="t('view.tools.instance_log.search_placeholder')"
              size="sm"
              class="w-[200px] min-w-0"
              data-testid="filter-query"
            />
            <InputGroupField
              v-model="filters.creator"
              :maxlength="MAX_FILTER_LENGTH"
              :placeholder="t('view.tools.instance_log.creator_placeholder')"
              size="sm"
              class="w-[170px] min-w-0"
              data-testid="filter-creator"
            />
            <InputGroupField
              v-model="filters.participant"
              :maxlength="MAX_FILTER_LENGTH"
              :placeholder="t('view.tools.instance_log.participant_placeholder')"
              size="sm"
              class="w-[170px] min-w-0"
              data-testid="filter-participant"
            />
            <Select :model-value="filters.source || ALL" @update:model-value="pickSource">
              <SelectTrigger size="sm" class="w-[140px]" data-testid="filter-source"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem :value="ALL">{{ t("view.tools.instance_log.source_all") }}</SelectItem>
                  <SelectItem v-for="source in SIGHTING_SOURCES" :key="source" :value="source">{{ t(`view.tools.instance_log.source_${source}`) }}</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
            <InputGroupField
              v-model="filters.dateFrom"
              type="date"
              size="sm"
              class="w-[185px] min-w-0"
              input-class="tabular-nums"
              :aria-label="t('view.tools.instance_log.date_from')"
              data-testid="filter-date-from"
            >
              <template #leading>
                <InputGroupText class="text-xs">{{ t("view.tools.instance_log.date_from") }}</InputGroupText>
              </template>
            </InputGroupField>
            <InputGroupField
              v-model="filters.dateTo"
              type="date"
              size="sm"
              class="w-[170px] min-w-0"
              input-class="tabular-nums"
              :aria-label="t('view.tools.instance_log.date_to')"
              data-testid="filter-date-to"
            >
              <template #leading>
                <InputGroupText class="text-xs">{{ t("view.tools.instance_log.date_to") }}</InputGroupText>
              </template>
            </InputGroupField>
            <Button v-if="isFiltered" variant="ghost" size="sm" data-testid="filter-clear" @click="clearFilters">
              <X />
              {{ t("view.tools.instance_log.clear_filters") }}
            </Button>
          </div>
        </div>
      </template>
    </DataTableLayout>
  </div>
</template>

<script setup lang="ts">
import { ArrowLeft, RefreshCw, X } from "lucide-vue-next";
import { computed, onActivated, watch } from "vue";
import { toast } from "vue-sonner";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import Button from "@/components/ui/button/Button.vue";
import DataTableLayout from "@/components/ui/data-table/DataTableLayout.vue";
import InputGroupField from "@/components/ui/input-group/InputGroupField.vue";
import InputGroupText from "@/components/ui/input-group/InputGroupText.vue";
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
import { useAppearanceSettingsStore } from "@/stores/settings/appearance";
import { logError } from "@/stores/vrcx-messages";
import { useInstanceLog } from "./composables/use-instance-log";
import { createSightingColumns } from "./sighting-columns.tsx";

defineOptions({ name: "InstanceLogView" });

const ALL = "all";

const { t } = useI18n();
const router = useRouter();
const route = useRoute();
const appearanceSettingsStore = useAppearanceSettingsStore();

function showLoadError(error: unknown) {
  logError(error);
  toast.error(t("view.tools.instance_log.load_failed"));
}

const { filters, sightings, isLoading, isFiltered, load, applyQuery, clearFilters } = useInstanceLog(showLoadError);
const pageSizes = computed(() => appearanceSettingsStore.tablePageSizes);

function reload() {
  void load().catch(showLoadError);
}

function applyRouteFilters(): boolean {
  if (!hasSightingFilters(readSightingFilters(route.query))) {
    return false;
  }
  applyQuery(route.query);
  return true;
}

function pickSource(value: unknown) {
  filters.value.source = asSightingSource(value);
}

function goBack() {
  void router.push({ name: "tools" }).catch(logError);
}

function lookUpByName(displayName: string) {
  void lookupUser({ displayName }).catch(logError);
}

function filterByCreator(creator: string) {
  filters.value.creator = creator;
}

const table = useVrcxVueTable({
  persistKey: "peopleSeen",
  get data() {
    return sightings.value;
  },
  columns: createSightingColumns({ onOpenUser: showUserDialog, onOpenGroup: showGroupDialog, onLookUp: lookUpByName, onFilterCreator: filterByCreator }),
  getRowId: (row) => row.id,
  initialSorting: [{ id: "at", desc: true }],
  initialPagination: { pageIndex: 0, pageSize: appearanceSettingsStore.tablePageSize },
  tableOptions: { autoResetPageIndex: false },
});

function resize(size: number) {
  table.pagination.value = { ...table.pagination.value, pageIndex: 0, pageSize: size };
}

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
    if (route.name === "instance-log" && applyRouteFilters()) {
      reload();
    }
  }
);

onActivated(() => {
  applyRouteFilters();
  reload();
});
</script>
