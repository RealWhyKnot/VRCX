import { computed, onScopeDispose, reactive, ref, shallowRef, watch } from "vue";

import { database } from "../../../services/database";
import { MAX_FILTER_LENGTH, hasSightingFilters, readSightingFilters, type SightingFilters, type SightingRow } from "../../../shared/utils/instance-sightings";
import { createGameLogEntityFilters } from "../../../stores/gameLog/entity-filters";
import { useGroupStore } from "../../../stores/group";
import { useUserStore } from "../../../stores/user";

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

export function useInstanceSightings(onError: (error: unknown) => void) {
  const entity = createGameLogEntityFilters({
    cachedUsers: useUserStore().cachedUsers,
    cachedGroups: useGroupStore().cachedGroups,
  });
  const initial = readSightingFilters({});
  const filtersState: SightingFilters = reactive({
    query: initial.query,
    creator: entity.creator,
    participant: entity.participant,
    source: initial.source,
    dateFrom: initial.dateFrom,
    dateTo: initial.dateTo,
  });
  const filters = ref<SightingFilters>(filtersState);
  const creatorDisplay = entity.entityCreatorDisplay;
  const participantDisplay = entity.entityParticipantDisplay;
  const sightings = shallowRef<SightingRow[]>([]);
  const loadedFilters = shallowRef<SightingFilters>({ ...initial });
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
        loadedFilters.value = wanted;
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
    entity.setEntityFilterInput("creator", text);
  }

  function setParticipantInput(text: string): void {
    entity.setEntityFilterInput("participant", text);
  }

  function setCreatorFilter(value: string, name?: string): void {
    entity.applyEntityFilter("creator", value, name);
  }

  function applyQuery(query: Readonly<Record<string, unknown>>): void {
    const next = readSightingFilters(query);
    filtersState.query = next.query;
    filtersState.source = next.source;
    filtersState.dateFrom = next.dateFrom;
    filtersState.dateTo = next.dateTo;
    entity.applyEntityFilter("creator", next.creator, readQueryText(query["creatorName"]));
    entity.applyEntityFilter("participant", next.participant, readQueryText(query["participantName"]));
  }

  function clearFilters(): void {
    const empty = readSightingFilters({});
    filtersState.query = empty.query;
    filtersState.source = empty.source;
    filtersState.dateFrom = empty.dateFrom;
    filtersState.dateTo = empty.dateTo;
    entity.clearEntityFilters();
  }

  function clearPanelFilters(): void {
    filtersState.dateFrom = "";
    filtersState.dateTo = "";
    entity.clearEntityFilters();
  }

  return {
    filters,
    creatorDisplay,
    participantDisplay,
    sightings,
    loadedFilters,
    isLoading,
    isFiltered,
    load,
    applyQuery,
    clearFilters,
    clearPanelFilters,
    setCreatorInput,
    setParticipantInput,
    setCreatorFilter,
  };
}
