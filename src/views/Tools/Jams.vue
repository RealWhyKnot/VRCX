<template>
  <div class="x-container x-container-auto-height">
    <div class="mb-2 ml-2 flex min-w-0 shrink-0 flex-wrap items-center gap-2">
      <Button variant="ghost" size="sm" class="mr-1" @click="goBack">
        <ArrowLeft />
        {{ t(selectedJam ? "view.tools.jams.title" : "nav_tooltip.tools") }}
      </Button>
      <span class="header min-w-0 flex-1 basis-0 truncate" :title="title">{{ title }}</span>
      <div class="flex min-w-0 flex-wrap items-center gap-2">
        <ToggleGroup v-if="!selectedJam" type="single" variant="outline" size="sm" :model-value="type" @update:model-value="selectType">
          <ToggleGroupItem value="world">{{ t("view.tools.jams.world") }}</ToggleGroupItem>
          <ToggleGroupItem value="avatar">{{ t("view.tools.jams.avatar") }}</ToggleGroupItem>
        </ToggleGroup>
        <Select v-if="!selectedJam" :model-value="stateFilter" @update:model-value="selectState">
          <SelectTrigger size="sm" class="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{{ t("view.tools.jams.all_states") }}</SelectItem>
            <SelectItem value="submissions_open">{{ t("view.tools.jams.open") }}</SelectItem>
            <SelectItem value="submissions_closed">{{ t("view.tools.jams.submissions_closed") }}</SelectItem>
            <SelectItem value="winners_selected">{{ t("view.tools.jams.winners_selected") }}</SelectItem>
            <SelectItem value="announced">{{ t("view.tools.jams.announced") }}</SelectItem>
            <SelectItem value="closed">{{ t("view.tools.jams.closed") }}</SelectItem>
          </SelectContent>
        </Select>
        <InputGroupField v-model="searchText" size="sm" clearable :maxlength="100" :placeholder="t('view.feed.search_placeholder')" class="w-52 min-w-0" />
      </div>
    </div>

    <DataTableLayout
      v-if="selectedJam"
      :table="submissionTable.table"
      :loading="isLoading"
      auto-height
      :page-sizes="pageSizes"
      :total-items="filteredSubmissions.length"
      :on-page-size-change="(size) => resizeTable(submissionTable, size)"
    >
      <template #empty>
        <Button v-if="hasError" size="sm" variant="outline" @click="loadRows">{{ t("common.actions.retry") }}</Button>
        <DataTableEmpty v-else-if="!isLoading" :type="submissions.length > 0 ? 'nomatch' : 'nodata'" />
      </template>
    </DataTableLayout>
    <DataTableLayout
      v-else
      :table="jamTable.table"
      :loading="isLoading"
      auto-height
      :page-sizes="pageSizes"
      :total-items="filteredJams.length"
      :on-page-size-change="(size) => resizeTable(jamTable, size)"
    >
      <template #empty>
        <Button v-if="hasError" size="sm" variant="outline" @click="loadRows">{{ t("common.actions.retry") }}</Button>
        <DataTableEmpty v-else-if="!isLoading" :type="jams.length > 0 ? 'nomatch' : 'nodata'" />
      </template>
    </DataTableLayout>
  </div>
</template>

<script setup lang="ts">
import { ArrowLeft } from "lucide-vue-next";
import { computed, h, onActivated, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { jamRequest, type JamState, type JamType } from "@/api/jam";
import Badge from "@/components/ui/badge/Badge.vue";
import Button from "@/components/ui/button/Button.vue";
import DataTableEmpty from "@/components/ui/data-table/DataTableEmpty.vue";
import DataTableLayout from "@/components/ui/data-table/DataTableLayout.vue";
import InputGroupField from "@/components/ui/input-group/InputGroupField.vue";
import Select from "@/components/ui/select/Select.vue";
import SelectContent from "@/components/ui/select/SelectContent.vue";
import SelectItem from "@/components/ui/select/SelectItem.vue";
import SelectTrigger from "@/components/ui/select/SelectTrigger.vue";
import SelectValue from "@/components/ui/select/SelectValue.vue";
import ToggleGroup from "@/components/ui/toggle-group/ToggleGroup.vue";
import ToggleGroupItem from "@/components/ui/toggle-group/ToggleGroupItem.vue";
import { showAvatarDialog } from "@/coordinators/avatar-coordinator";
import { formatDateFilter } from "@/coordinators/date-coordinator";
import { showWorldDialog } from "@/coordinators/world-coordinator";
import { useVrcxVueTable, type VrcxColumn } from "@/lib/table/use-vrcx-vue-table";
import { useAppearanceSettingsStore } from "@/stores/settings/appearance";
import { logError } from "@/stores/vrcx-messages";
import type { Json } from "@/types/vrcx";
import type { Jam, JamSubmission } from "vrchat";
import { sortButton } from "./table-cells.tsx";

defineOptions({ name: "JamsView" });

const { t } = useI18n();
const router = useRouter();
const appearanceSettingsStore = useAppearanceSettingsStore();

const type = ref<JamType>("world");
const stateFilter = ref<"all" | JamState>("all");
const searchText = ref("");
const selectedJam = shallowRef<Json<Jam>>();
const jams = shallowRef<Json<Jam>[]>([]);
const submissions = shallowRef<Json<JamSubmission>[]>([]);
const isLoading = ref(false);
const hasError = ref(false);
let generation = 0;

const title = computed(() => asText(selectedJam.value?.title) || t("view.tools.jams.title"));
const pageSizes = computed(() => appearanceSettingsStore.tablePageSizes);

function asText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function readDate(dates: unknown, key: "submissionsOpened" | "submissionsClosed" | "closed"): string {
  if (typeof dates !== "object" || dates === null) return "";
  const value: unknown = Reflect.get(dates, key);
  return typeof value === "string" ? value : "";
}

const filteredJams = computed(() => {
  const query = searchText.value.trim().toLowerCase();
  if (!query) return jams.value;
  return jams.value.filter((jam) => asText(jam.title).toLowerCase().includes(query) || jamState(asText(jam.state)).toLowerCase().includes(query));
});

const filteredSubmissions = computed(() => {
  const query = searchText.value.trim().toLowerCase();
  if (!query) return submissions.value;
  return submissions.value.filter(
    (submission) => asText(submission.description).toLowerCase().includes(query) || asText(submission.contentId).toLowerCase().includes(query)
  );
});

const jamColumns = computed<VrcxColumn<Json<Jam>>[]>(() => [
  {
    accessorKey: "title",
    size: 260,
    minSize: 160,
    meta: { stretch: true, label: () => t("view.tools.jams.title") },
    header: ({ column }) => sortButton(column, t("view.tools.jams.title")),
    cell: ({ row }) => {
      const label = asText(row.original.title);
      return h(
        "button",
        {
          type: "button",
          class:
            "flex w-full min-w-0 cursor-pointer items-center rounded-sm pl-2 text-left text-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring",
          title: label,
          onClick: () => selectJam(row.original),
        },
        [h("span", { class: "min-w-0 truncate" }, label)]
      );
    },
  },
  {
    accessorKey: "state",
    size: 164,
    minSize: 132,
    meta: { label: () => t("view.tools.jams.state") },
    header: ({ column }) => sortButton(column, t("view.tools.jams.state")),
    cell: ({ row }) => {
      const stateLabel = jamState(asText(row.original.state));
      return h(Badge, { variant: "outline", class: "max-w-full", title: stateLabel }, () => h("span", { class: "truncate" }, stateLabel));
    },
  },
  {
    id: "opens",
    accessorFn: (row) => readDate(row.stateChangeDates, "submissionsOpened"),
    size: 130,
    minSize: 100,
    meta: { label: () => t("view.tools.jams.opens") },
    header: ({ column }) => sortButton(column, t("view.tools.jams.opens")),
    cell: ({ row }) =>
      h("span", { class: "block truncate pl-2 tabular-nums text-muted-foreground" }, dateLabel(readDate(row.original.stateChangeDates, "submissionsOpened"))),
  },
  {
    id: "closes",
    accessorFn: (row) => readDate(row.stateChangeDates, "submissionsClosed") || readDate(row.stateChangeDates, "closed"),
    size: 130,
    minSize: 100,
    meta: { label: () => t("view.tools.jams.closes") },
    header: ({ column }) => sortButton(column, t("view.tools.jams.closes")),
    cell: ({ row }) =>
      h(
        "span",
        { class: "block truncate pl-2 tabular-nums text-muted-foreground" },
        dateLabel(readDate(row.original.stateChangeDates, "submissionsClosed") || readDate(row.original.stateChangeDates, "closed"))
      ),
  },
]);

const submissionColumns = computed<VrcxColumn<Json<JamSubmission>>[]>(() => [
  {
    id: "submission",
    accessorFn: (row) => asText(row.description) || asText(row.contentId),
    size: 320,
    minSize: 180,
    meta: { stretch: true, label: () => t("view.tools.jams.submission") },
    header: ({ column }) => sortButton(column, t("view.tools.jams.submission")),
    cell: ({ row }) => {
      const label = asText(row.original.description) || asText(row.original.contentId);
      return h(
        "button",
        {
          type: "button",
          class:
            "flex w-full min-w-0 cursor-pointer items-center rounded-sm pl-2 text-left text-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring",
          title: label,
          onClick: () => openSubmission(row.original.contentId),
        },
        [h("span", { class: "min-w-0 truncate" }, label)]
      );
    },
  },
  {
    id: "submitted",
    accessorKey: "created_at",
    size: 140,
    minSize: 110,
    meta: { label: () => t("view.tools.jams.submitted") },
    header: ({ column }) => sortButton(column, t("view.tools.jams.submitted")),
    cell: ({ row }) => h("span", { class: "block truncate pl-2 tabular-nums text-muted-foreground" }, formatDateFilter(row.original.created_at, "short")),
  },
]);

const initialPagination = { pageIndex: 0, pageSize: appearanceSettingsStore.tablePageSize };
const tableOptions = { autoResetPageIndex: false };

const jamTable = useVrcxVueTable({
  persistKey: "jams",
  get data() {
    return filteredJams.value;
  },
  columns: jamColumns,
  getRowId: (row) => row.id,
  initialPagination,
  tableOptions,
});

const submissionTable = useVrcxVueTable({
  persistKey: "jamSubmissions",
  get data() {
    return filteredSubmissions.value;
  },
  columns: submissionColumns,
  getRowId: (row) => row.id,
  initialPagination,
  tableOptions,
});

function resizeTable(target: { pagination: { value: { pageIndex: number; pageSize: number } } }, size: number) {
  target.pagination.value = { ...target.pagination.value, pageIndex: 0, pageSize: size };
}

function resetPage(target: { pagination: { value: { pageIndex: number; pageSize: number } } }) {
  target.pagination.value = { ...target.pagination.value, pageIndex: 0 };
}

watch(searchText, () => {
  resetPage(selectedJam.value ? submissionTable : jamTable);
});

onActivated(() => void loadRows().catch(logError));

async function loadRows() {
  const requestGeneration = ++generation;
  isLoading.value = true;
  hasError.value = false;
  try {
    const jam = selectedJam.value;
    if (jam) {
      const rows = await jamRequest.getSubmissions(jam.id);
      if (requestGeneration === generation) submissions.value = rows;
    } else {
      const rows = await jamRequest.getJams(type.value, stateFilter.value === "all" ? undefined : stateFilter.value);
      if (requestGeneration === generation) jams.value = rows;
    }
  } catch (error) {
    if (requestGeneration === generation) {
      hasError.value = true;
      if (selectedJam.value) submissions.value = [];
      else jams.value = [];
    }
    logError(error);
  } finally {
    if (requestGeneration === generation) isLoading.value = false;
  }
}

function selectType(value: unknown) {
  if ((value !== "world" && value !== "avatar") || type.value === value) return;
  type.value = value;
  searchText.value = "";
  resetPage(jamTable);
  void loadRows().catch(logError);
}

function selectState(value: unknown) {
  if (
    value !== "all" &&
    value !== "announced" &&
    value !== "submissions_open" &&
    value !== "submissions_closed" &&
    value !== "winners_selected" &&
    value !== "closed"
  ) {
    return;
  }
  if (stateFilter.value === value) {
    return;
  }
  stateFilter.value = value;
  resetPage(jamTable);
  void loadRows().catch(logError);
}

function selectJam(jam: Json<Jam>) {
  selectedJam.value = jam;
  searchText.value = "";
  resetPage(submissionTable);
  void loadRows().catch(logError);
}

function goBack() {
  if (selectedJam.value) {
    selectedJam.value = undefined;
    searchText.value = "";
    resetPage(jamTable);
    void loadRows().catch(logError);
  } else {
    void router.push({ name: "tools" }).catch(logError);
  }
}

function openSubmission(contentId: unknown) {
  const id = asText(contentId);
  if (id.startsWith("avtr_")) showAvatarDialog(id);
  else if (id.startsWith("wrld_")) showWorldDialog(id);
}

function jamState(state: string) {
  if (state === "submissions_open") return t("view.tools.jams.open");
  if (state === "submissions_closed") return t("view.tools.jams.submissions_closed");
  if (state === "winners_selected") return t("view.tools.jams.winners_selected");
  if (state === "announced") return t("view.tools.jams.announced");
  if (state === "closed") return t("view.tools.jams.closed");
  return state;
}

function dateLabel(date: string | null | undefined) {
  return date ? formatDateFilter(date, "short") : "\u2014";
}
</script>
