import { storeToRefs } from "pinia";
import { computed, onScopeDispose, reactive, ref, shallowRef, watch } from "vue";

import { database } from "../../../services/database";
import { MAX_FILTER_LENGTH, hasSightingFilters, readSightingFilters, type SightingFilters, type SightingRow } from "../../../shared/utils/instance-sightings";
import { useGameLogStore } from "../../../stores/gameLog";

const SEARCH_DELAY_MS = 300;

function readQueryText(value: unknown): string {
  const first: unknown = Array.isArray(value) ? value[0] : value;
  return typeof first === "string" ? first.trim().slice(0, MAX_FILTER_LENGTH) : "";
}

function filterKey(filters: SightingFilters): string {
  return JSON.stringify([
    filters.query.trim(),
    filters.creator.trim(),
    filters.participant.trim(),
    filters.source,
    filters.dateFrom.trim(),
    filters.dateTo.trim(),
  ]);
}

export function sightingsRouteQueryKey(query: Readonly<Record<string, unknown>>): string {
  return JSON.stringify([readSightingFilters(query), readQueryText(query["creatorName"]), readQueryText(query["participantName"])]);
}

export function useInstanceLog(onError: (error: unknown) => void) {
  const gameLogStore = useGameLogStore();
  const { sessionsCreator, sessionsParticipant, entityCreatorDisplay, entityParticipantDisplay } = storeToRefs(gameLogStore);
  const initial = readSightingFilters({});
  const filtersState: SightingFilters = reactive({
    query: initial.query,
    creator: sessionsCreator,
    participant: sessionsParticipant,
    source: initial.source,
    dateFrom: initial.dateFrom,
    dateTo: initial.dateTo,
  });
  const filters = ref<SightingFilters>(filtersState);
  const creatorDisplay = computed(() => entityCreatorDisplay.value);
  const participantDisplay = computed(() => entityParticipantDisplay.value);
  const sightings = shallowRef<SightingRow[]>([]);
  const isLoading = ref(false);
  const isFiltered = computed(() => hasSightingFilters(filters.value));
  let latest = 0;
  let loadedKey = "";
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function load(): Promise<void> {
    clearTimeout(timer);
    if (isLoading.value && filterKey(filters.value) === loadedKey) {
      return;
    }
    latest += 1;
    const ticket = latest;
    const wanted = { ...filters.value };
    loadedKey = filterKey(wanted);
    isLoading.value = true;
    try {
      const rows = await database.searchInstanceSightings(wanted);
      if (ticket === latest) {
        sightings.value = rows;
      }
    } finally {
      if (ticket === latest) {
        isLoading.value = false;
      }
    }
  }

  watch(
    filters,
    (next) => {
      clearTimeout(timer);
      if (filterKey(next) === loadedKey) {
        return;
      }
      timer = setTimeout(() => {
        load().catch(onError);
      }, SEARCH_DELAY_MS);
    },
    { deep: true }
  );

  onScopeDispose(() => {
    clearTimeout(timer);
  });

  function setCreatorInput(text: string): void {
    gameLogStore.setEntityFilterInput("creator", text);
  }

  function setParticipantInput(text: string): void {
    gameLogStore.setEntityFilterInput("participant", text);
  }

  function setCreatorFilter(value: string, name?: string): void {
    gameLogStore.applyEntityFilter("creator", value, name);
  }

  function applyQuery(query: Readonly<Record<string, unknown>>): void {
    const next = readSightingFilters(query);
    filtersState.query = next.query;
    filtersState.source = next.source;
    filtersState.dateFrom = next.dateFrom;
    filtersState.dateTo = next.dateTo;
    gameLogStore.applyEntityFilter("creator", next.creator, readQueryText(query["creatorName"]));
    gameLogStore.applyEntityFilter("participant", next.participant, readQueryText(query["participantName"]));
  }

  function clearFilters(): void {
    const empty = readSightingFilters({});
    filtersState.query = empty.query;
    filtersState.source = empty.source;
    filtersState.dateFrom = empty.dateFrom;
    filtersState.dateTo = empty.dateTo;
    gameLogStore.clearEntityFilters();
  }

  return {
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
  };
}
