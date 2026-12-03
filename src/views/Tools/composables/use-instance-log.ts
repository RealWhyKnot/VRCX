import { computed, onScopeDispose, ref, shallowRef, watch } from "vue";

import { database } from "../../../services/database";
import { hasSightingFilters, readSightingFilters, type SightingFilters, type SightingRow } from "../../../shared/utils/instance-sightings";

const SEARCH_DELAY_MS = 300;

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

export function useInstanceLog(onError: (error: unknown) => void) {
  const filters = ref<SightingFilters>(readSightingFilters({}));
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

  function applyQuery(query: Readonly<Record<string, unknown>>): void {
    filters.value = readSightingFilters(query);
  }

  function clearFilters(): void {
    filters.value = readSightingFilters({});
  }

  return { filters, sightings, isLoading, isFiltered, load, applyQuery, clearFilters };
}
