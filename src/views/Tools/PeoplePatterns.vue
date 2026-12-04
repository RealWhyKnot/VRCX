<template>
  <div class="x-container x-container-auto-height">
    <DataTableLayout
      :table="activeTable.table"
      :loading="isLoading"
      auto-height
      :page-sizes="pageSizes"
      :total-items="activeTotal"
      :on-page-size-change="(size) => resizeTable(activeTable, size)"
    >
      <template #toolbar>
        <PeoplePatternsToolbar v-model:view="view" v-model:search="searchText" :is-loading="isLoading" @refresh="reload" />
      </template>
    </DataTableLayout>
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, ref, shallowRef, watch } from "vue";
import { toast } from "vue-sonner";
import { useI18n } from "vue-i18n";

import DataTableLayout from "@/components/ui/data-table/DataTableLayout.vue";
import { showGroupDialog } from "@/coordinators/group-dialog-coordinator";
import { openInstanceLog } from "@/coordinators/instance-log-coordinator";
import { lookupUser, showUserDialog } from "@/coordinators/user-coordinator";
import { showWorldDialog } from "@/coordinators/world-coordinator";
import { useVrcxVueTable } from "@/lib/table/use-vrcx-vue-table";
import { database } from "@/services/database";
import {
  buildGatherings,
  buildOnlineOverlap,
  buildVoteKicks,
  filterGatherings,
  filterOnlineOverlap,
  filterRepeatEncounters,
  filterSpottedPeople,
  filterTopInstanceHosts,
  filterVoteKicks,
  patternWindowStart,
  type Gathering,
  type OnlineOverlap,
  type PeopleView,
  type RepeatEncounter,
  type SpottedPerson,
  type TopInstanceHost,
  type VoteKick,
} from "@/shared/utils/people-patterns";
import { useAppearanceSettingsStore } from "@/stores/settings/appearance";
import { useUserStore } from "@/stores/user";
import { logError } from "@/stores/vrcx-messages";
import PeoplePatternsToolbar from "./components/PeoplePatternsToolbar.vue";
import {
  createGatheringColumns,
  createHostColumns,
  createOverlapColumns,
  createRepeatColumns,
  createSpottedColumns,
  createVoteKickColumns,
  type PeopleRow,
  type SightingsQuery,
} from "./people-patterns-columns.tsx";

defineOptions({ name: "PeoplePatternsView" });

const { t } = useI18n();
const userStore = useUserStore();
const appearanceSettingsStore = useAppearanceSettingsStore();

const view = ref<PeopleView>("repeat");
const searchText = ref("");
const isLoading = ref(false);
const loaded = new Set<PeopleView>();
const encounters = shallowRef<RepeatEncounter[]>([]);
const gatherings = shallowRef<Gathering[]>([]);
const overlaps = shallowRef<OnlineOverlap[]>([]);
const voteKicks = shallowRef<VoteKick[]>([]);
const hosts = shallowRef<TopInstanceHost[]>([]);
const spotted = shallowRef<SpottedPerson[]>([]);

const repeatRows = computed<PeopleRow[]>(() => filterRepeatEncounters(encounters.value, searchText.value).map((item) => ({ kind: "repeat", item })));
const gatheringRows = computed<PeopleRow[]>(() => filterGatherings(gatherings.value, searchText.value).map((item) => ({ kind: "gatherings", item })));
const overlapRows = computed<PeopleRow[]>(() => filterOnlineOverlap(overlaps.value, searchText.value).map((item) => ({ kind: "overlap", item })));
const voteKickRows = computed<PeopleRow[]>(() => filterVoteKicks(voteKicks.value, searchText.value).map((item) => ({ kind: "votekicks", item })));
const hostRows = computed<PeopleRow[]>(() => filterTopInstanceHosts(hosts.value, searchText.value).map((item) => ({ kind: "hosts", item })));
const spottedRows = computed<PeopleRow[]>(() => filterSpottedPeople(spotted.value, searchText.value).map((item) => ({ kind: "spotted", item })));

const loaders = {
  repeat: async () => {
    encounters.value = await database.getRepeatEncounters(userStore.currentUser.id);
  },
  gatherings: async () => {
    gatherings.value = buildGatherings(await database.getFriendStays(patternWindowStart(Date.now())));
  },
  overlap: async () => {
    const now = Date.now();
    const since = patternWindowStart(now);
    const [events, ownSpans] = await Promise.all([database.getFriendPresenceSince(since), database.getOwnLocationSpans(since)]);
    overlaps.value = buildOnlineOverlap(events, ownSpans, now);
  },
  votekicks: async () => {
    voteKicks.value = buildVoteKicks(await database.getVoteKickEvents());
  },
  hosts: async () => {
    hosts.value = await database.getTopInstanceHosts();
  },
  spotted: async () => {
    spotted.value = await database.getSpottedPeople(userStore.currentUser.id);
  },
} as const satisfies Record<PeopleView, () => Promise<void>>;

async function load(target: PeopleView) {
  if (isLoading.value) {
    return;
  }
  isLoading.value = true;
  try {
    await loaders[target]();
    loaded.add(target);
  } catch (error) {
    logError(error);
    toast.error(t("view.tools.people_patterns.load_failed"));
  } finally {
    isLoading.value = false;
  }
  if (view.value !== target && !loaded.has(view.value)) {
    await load(view.value);
  }
}

function reload() {
  void load(view.value).catch(logError);
}

function openSightings(query: SightingsQuery) {
  openInstanceLog(query);
}

function lookUpVoteKickUser(displayName: string) {
  void lookupUser({ displayName }).catch(logError);
}

const columnOptions = { onOpenUser: showUserDialog };
const pageSizes = computed(() => appearanceSettingsStore.tablePageSizes);
const initialPagination = { pageIndex: 0, pageSize: appearanceSettingsStore.tablePageSize };
const tableOptions = { autoResetPageIndex: false };

const repeatTable = useVrcxVueTable<PeopleRow>({
  persistKey: "peopleRepeat",
  get data() {
    return repeatRows.value;
  },
  columns: createRepeatColumns(columnOptions),
  getRowId: (row) => (row.kind === "repeat" ? row.item.id : ""),
  initialSorting: [{ id: "placeCount", desc: true }],
  initialPagination,
  tableOptions,
});

const gatheringTable = useVrcxVueTable<PeopleRow>({
  persistKey: "peopleGatherings",
  get data() {
    return gatheringRows.value;
  },
  columns: createGatheringColumns(columnOptions),
  getRowId: (row) => (row.kind === "gatherings" ? row.item.id : ""),
  initialSorting: [{ id: "startedAt", desc: true }],
  initialPagination,
  tableOptions,
});

const overlapTable = useVrcxVueTable<PeopleRow>({
  persistKey: "peopleOverlap",
  get data() {
    return overlapRows.value;
  },
  columns: createOverlapColumns(columnOptions),
  getRowId: (row) => (row.kind === "overlap" ? row.item.id : ""),
  initialSorting: [{ id: "timeTogether", desc: true }],
  initialPagination,
  tableOptions,
});

const voteKickTable = useVrcxVueTable<PeopleRow>({
  persistKey: "peopleVoteKicks",
  get data() {
    return voteKickRows.value;
  },
  columns: createVoteKickColumns({ onLookUp: lookUpVoteKickUser }),
  getRowId: (row) => (row.kind === "votekicks" ? row.item.id : ""),
  initialSorting: [{ id: "at", desc: true }],
  initialPagination,
  tableOptions,
});

const hostTable = useVrcxVueTable<PeopleRow>({
  persistKey: "peopleHosts",
  get data() {
    return hostRows.value;
  },
  columns: createHostColumns({ onOpenUser: showUserDialog, onOpenGroup: showGroupDialog, onOpenWorld: showWorldDialog, onOpenInstanceLog: openSightings }),
  getRowId: (row) => (row.kind === "hosts" ? row.item.creatorId : ""),
  initialSorting: [{ id: "sightingCount", desc: true }],
  initialPagination,
  tableOptions,
});

const spottedTable = useVrcxVueTable<PeopleRow>({
  persistKey: "peopleSpotted",
  get data() {
    return spottedRows.value;
  },
  columns: createSpottedColumns({ onOpenUser: showUserDialog, onOpenWorld: showWorldDialog, onOpenInstanceLog: openSightings }),
  getRowId: (row) => (row.kind === "spotted" ? row.item.userId : ""),
  initialSorting: [{ id: "sightingCount", desc: true }],
  initialPagination,
  tableOptions,
});

const tables = {
  repeat: repeatTable,
  gatherings: gatheringTable,
  overlap: overlapTable,
  votekicks: voteKickTable,
  hosts: hostTable,
  spotted: spottedTable,
} as const satisfies Record<PeopleView, ReturnType<typeof useVrcxVueTable<PeopleRow>>>;

const rowCounts = computed(() => ({
  repeat: repeatRows.value.length,
  gatherings: gatheringRows.value.length,
  overlap: overlapRows.value.length,
  votekicks: voteKickRows.value.length,
  hosts: hostRows.value.length,
  spotted: spottedRows.value.length,
}));

const activeTable = computed(() => tables[view.value]);
const activeTotal = computed(() => rowCounts.value[view.value]);

function resizeTable(target: ReturnType<typeof useVrcxVueTable<PeopleRow>>, size: number) {
  target.pagination.value = { ...target.pagination.value, pageIndex: 0, pageSize: size };
}

watch(view, (next) => {
  if (!loaded.has(next)) {
    void load(next).catch(logError);
  }
});

onActivated(() => {
  loaded.clear();
  reload();
});
</script>
