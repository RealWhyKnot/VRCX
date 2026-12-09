import { computed, onScopeDispose, ref, watch } from "vue";

import { instanceRequest } from "../../../api/instance";
import { recordDiscoveredSightings } from "../../../coordinators/instance-sighting-coordinator";
import {
  DISCOVER_MAX_VIBES,
  DISCOVER_PAGE_SIZE,
  buildDiscoverQuery,
  clampOccupants,
  createDiscoverFilters,
  filterDiscovered,
  parseDiscovery,
  type DiscoveredInstance,
} from "../../../shared/utils/instance-discovery";
import { logError } from "../../../stores/vrcx-messages";

export type InstanceBrowserSource = "discover" | "active";

export const INSTANCE_BROWSER_VIEWS = ["discover", "active", "sightings"] as const;

export type InstanceBrowserView = (typeof INSTANCE_BROWSER_VIEWS)[number];

const REFRESH_DELAY_MS = 400;

export function useInstanceBrowser(peopleAt?: (instance: DiscoveredInstance) => readonly string[]) {
  const filters = ref(createDiscoverFilters());
  const source = ref<InstanceBrowserSource>("discover");
  const searchText = ref("");
  const instances = ref<DiscoveredInstance[]>([]);
  const isLoading = ref(false);
  const hasLoadFailed = ref(false);
  const hasMore = ref(false);
  let latest = 0;
  let nextOffset = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const hasDiscoverFilters = computed(() => {
    const current = filters.value;
    return Boolean(
      current.region ||
      current.platform ||
      current.categoryId ||
      current.vibeIds.length > 0 ||
      current.minOccupants > 0 ||
      current.isGroupHosted ||
      current.isTrendingOnly
    );
  });

  const hasActiveFilters = computed(() => searchText.value.trim().length > 0 || (source.value === "discover" && hasDiscoverFilters.value));

  const visibleInstances = computed<DiscoveredInstance[]>(() => filterDiscovered(instances.value, searchText.value, peopleAt));

  async function fetchPage(offset: number): Promise<DiscoveredInstance[]> {
    const raw: unknown =
      source.value === "active"
        ? await instanceRequest.getActiveInstances({ n: DISCOVER_PAGE_SIZE, offset })
        : await instanceRequest.discoverInstances(buildDiscoverQuery(filters.value));
    return parseDiscovery(raw);
  }

  async function load(offset: number): Promise<void> {
    clearTimeout(timer);
    latest += 1;
    const ticket = latest;
    isLoading.value = true;
    hasLoadFailed.value = false;
    try {
      const page = await fetchPage(offset);
      if (ticket !== latest) {
        return;
      }
      recordDiscoveredSightings(page, source.value);
      const known = new Set(offset > 0 ? instances.value.map((instance) => instance.location) : []);
      const fresh = page.filter((instance) => !known.has(instance.location));
      instances.value = offset > 0 ? [...instances.value, ...fresh] : fresh;
      nextOffset = offset + DISCOVER_PAGE_SIZE;
      hasMore.value = source.value === "active" && page.length >= DISCOVER_PAGE_SIZE;
    } catch (err) {
      if (ticket === latest) {
        hasLoadFailed.value = true;
        if (offset === 0) {
          instances.value = [];
        }
        hasMore.value = false;
      }
      logError(err);
    } finally {
      if (ticket === latest) {
        isLoading.value = false;
      }
    }
  }

  function refresh(): Promise<void> {
    return load(0);
  }

  function loadMore(): Promise<void> {
    return load(nextOffset);
  }

  function setSource(next: InstanceBrowserSource): Promise<void> {
    if (next === source.value) {
      return Promise.resolve();
    }
    source.value = next;
    instances.value = [];
    hasMore.value = false;
    return refresh();
  }

  watch(
    filters,
    () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        refresh().catch(logError);
      }, REFRESH_DELAY_MS);
    },
    { deep: true }
  );

  onScopeDispose(() => {
    clearTimeout(timer);
  });

  function setVibes(value: unknown): void {
    const picked = Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
    filters.value.vibeIds = picked.slice(0, DISCOVER_MAX_VIBES);
  }

  function setMinOccupants(value: unknown): void {
    filters.value.minOccupants = clampOccupants(value);
  }

  function resetFilters(): void {
    if (source.value === "discover" && hasDiscoverFilters.value) {
      filters.value = createDiscoverFilters();
    }
    searchText.value = "";
  }

  return {
    filters,
    source,
    searchText,
    instances,
    visibleInstances,
    hasActiveFilters,
    isLoading,
    hasLoadFailed,
    hasMore,
    refresh,
    loadMore,
    setSource,
    setVibes,
    setMinOccupants,
    resetFilters,
  };
}
