import { nextTick } from "vue";
import { toast } from "vue-sonner";
import { i18n } from "../plugins/i18n";
import type { SearchWorlds } from "vrchat";

import { createDefaultWorldRef, type WorldPatch, type WorldRef } from "../shared/utils/world-transforms";
import { evictMapCache } from "../shared/utils/cache-utils";
import { getAvailablePlatforms } from "../shared/utils/platform-utils";
import { getBundleDateSize } from "./cache-coordinator";
import { parseLocation } from "../shared/utils/location-parser";
import { sanitizeEntityJson } from "../shared/utils/entity-transforms";
import { getWorldMemo } from "./memo-coordinator";
import { queryRequest } from "../api/query-request";
import { worldRequest } from "../api/world";
import { AppDebug } from "../services/app-config";
import { database } from "../services/database";
import { patchWorldFromEvent } from "../queries/entity-cache";
import { processBulk } from "../services/request";
import { applyFavorite } from "./favorite-sync";
import { useFavoriteStore } from "../stores/favorite";
import { useInstanceStore } from "../stores/instance";
import { useLocationStore } from "../stores/location";
import { logFailure } from "../stores/log-failure";
import { syncWorldSearchIndex, removeWorldSearchIndex } from "./search-index-coordinator";
import { useUiStore } from "../stores/ui";
import { useUserStore } from "../stores/user";
import { useWorldStore, type WorldDialogState } from "../stores/world";

type WorldDialogOptions = {
  forceRefresh?: boolean;
};

function displayLabel(name: string | undefined, id: string): string {
  if (name) {
    return name;
  }
  return id;
}

function applyWorldToDialog(dialog: WorldDialogState, ref: WorldRef) {
  const favoriteStore = useFavoriteStore();
  const { isPC, isQuest, isIos } = getAvailablePlatforms(ref.unityPackages, ref.supportedPlatforms);
  dialog.ref = ref;
  dialog.isFavorite = Boolean(favoriteStore.getCachedFavoritesByObjectId(dialog.id)) || favoriteStore.localWorldFavoritesList.includes(dialog.id);
  dialog.avatarScalingDisabled = ref.tags.includes("feature_avatar_scaling_disabled");
  dialog.focusViewDisabled = ref.tags.includes("feature_focus_view_disabled");
  dialog.isPC = isPC;
  dialog.isQuest = isQuest;
  dialog.isIos = isIos;
  useUiStore().setDialogCrumbLabel("world", dialog.id, displayLabel(ref.name, dialog.id));
}

function loadWorldDialogExtras(worldId: string) {
  const D = useWorldStore().worldDialog;
  queryRequest
    .fetch("worldPersistData", { worldId })
    .then((args) => {
      if (worldId === D.id && D.visible) {
        D.hasPersistData = args.json !== false;
      }
    })
    .catch(logFailure("Failed to load world persist data:"));
  worldRequest
    .getWorldRating({ worldId })
    .then((args) => {
      if (worldId === D.id) {
        D.rating = args.json?.value ?? null;
      }
    })
    .catch(logFailure("Failed to load world rating:"));
}

function loadWorldOwnerFeedback(worldId: string, ref: WorldRef) {
  const D = useWorldStore().worldDialog;
  if (!ref.authorId || ref.authorId !== useUserStore().currentUser.id || !ref.version || ref.version <= 0) {
    return;
  }
  worldRequest
    .getWorldFeedback({ worldId, versionId: ref.version })
    .then((args) => {
      if (worldId === D.id) {
        D.feedback = args.json ?? null;
      }
    })
    .catch(logFailure("Failed to load world feedback:"));
}

export function showWorldDialog(tag: string, shortName: string | null = null, options: WorldDialogOptions = {}) {
  const worldStore = useWorldStore();
  const uiStore = useUiStore();
  const instanceStore = useInstanceStore();
  const locationStore = useLocationStore();
  const t = i18n.global.t;

  const D = worldStore.worldDialog;
  const isForceRefresh = Boolean(options.forceRefresh);
  const L = parseLocation(tag);
  if (L.worldId === "") {
    return;
  }
  const isMainDialogOpen = uiStore.openDialog({
    type: "world",
    id: L.worldId,
    tag,
    shortName: shortName ?? "",
  });
  D.visible = true;
  if (isMainDialogOpen && D.id === L.worldId && !isForceRefresh) {
    uiStore.setDialogCrumbLabel("world", D.id, displayLabel(D.ref.name, D.id));
    instanceStore.applyWorldDialogInstances();
    nextTick(() => (D.loading = false)).catch(logFailure("Failed to clear world dialog loading state:"));
    return;
  }
  if (L.instanceId) {
    queryRequest
      .fetch(isForceRefresh ? "instance.force" : "instance", {
        worldId: L.worldId,
        instanceId: L.instanceId,
      })
      .catch(logFailure("Failed to load instance for world dialog:"));
  }
  L.shortName = shortName ?? "";
  D.id = L.worldId;
  D.$location = L;
  D.loading = true;
  D.inCache = false;
  D.cacheSize = "";
  D.cacheLocked = false;
  D.cachePath = "";
  D.fileAnalysis = {};
  D.rooms = [];
  D.lastVisit = "";
  D.visitCount = 0;
  D.timeSpent = 0;
  D.crowd = { count: 0, typicalUsers: 0, peakUsers: 0, instanceCount: 0 };
  D.isFavorite = false;
  D.avatarScalingDisabled = false;
  D.focusViewDisabled = false;
  D.isPC = false;
  D.isQuest = false;
  D.isIos = false;
  D.hasPersistData = false;
  D.rating = null;
  D.feedback = null;
  D.listings = [];
  D.memo = "";
  const LL = parseLocation(locationStore.lastLocation.location);
  let isCurrentWorldMatch = false;
  if (LL.worldId === D.id) {
    isCurrentWorldMatch = true;
  }
  getWorldMemo(D.id)
    .then((memo) => {
      if (memo.worldId === D.id) {
        D.memo = memo.memo;
      }
    })
    .catch(logFailure("Failed to load world memo:"));
  database
    .getLastVisit(D.id, isCurrentWorldMatch)
    .then((ref) => {
      if (ref.worldId === D.id) {
        D.lastVisit = ref.created_at;
      }
    })
    .catch(logFailure("Failed to load last visit:"));
  database
    .getVisitCount(D.id)
    .then((ref) => {
      if (ref.worldId === D.id) {
        D.visitCount = ref.visitCount;
      }
    })
    .catch(logFailure("Failed to load visit count:"));
  database
    .getTimeSpentInWorld(D.id)
    .then((ref) => {
      if (ref.worldId === D.id) {
        D.timeSpent = ref.timeSpent;
      }
    })
    .catch(logFailure("Failed to load time spent in world:"));
  const crowdWorldId = D.id;
  database
    .getWorldSightingSummary(crowdWorldId)
    .then((crowd) => {
      if (D.id === crowdWorldId) {
        D.crowd = crowd;
      }
    })
    .catch(logFailure("Failed to load world crowd:"));
  const worldId = L.worldId;
  const cachedRef = worldStore.cachedWorlds.get(worldId);
  if (cachedRef) {
    applyWorldToDialog(D, cachedRef);
  } else {
    D.ref = {};
  }
  const loadWorldRequest = worldRequest.getWorld({ worldId });
  if (cachedRef) {
    loadWorldDialogExtras(worldId);
  }
  loadWorldRequest
    .catch((err: unknown) => {
      if (D.id === worldId) {
        nextTick(() => (D.loading = false)).catch(logFailure("Failed to clear world dialog loading state:"));
        D.id = "";
        D.visible = false;
        uiStore.jumpBackDialogCrumb();
        toast.error(t("message.world.load_failed"));
      }
      throw err;
    })
    .then((args) => {
      const { ref } = args;
      if (D.id !== ref.id) {
        return;
      }
      applyWorldToDialog(D, ref);
      D.visible = true;
      D.loading = false;
      worldStore.updateVRChatWorldCache();
      if (!cachedRef) {
        loadWorldDialogExtras(ref.id);
      }
      loadWorldOwnerFeedback(ref.id, ref);
    })
    .catch(logFailure("Failed to apply world dialog:"));
}

type WorldCacheRow = Awaited<ReturnType<typeof database.getWorldCache>>[number];

export function toWorldInput(row: WorldCacheRow, id: string): WorldPatch & { id: string } {
  return {
    id,
    authorId: row.authorId ?? undefined,
    authorName: row.authorName ?? undefined,
    created_at: row.created_at ?? undefined,
    description: row.description ?? undefined,
    imageUrl: row.imageUrl ?? undefined,
    name: row.name ?? undefined,
    releaseStatus: row.releaseStatus ?? undefined,
    thumbnailImageUrl: row.thumbnailImageUrl ?? undefined,
    updated_at: row.updated_at ?? undefined,
    version: row.version ?? undefined,
  };
}

export function applyWorld(json: WorldPatch & { id: string }) {
  const worldStore = useWorldStore();
  const favoriteStore = useFavoriteStore();
  const instanceStore = useInstanceStore();
  const userStore = useUserStore();

  sanitizeEntityJson(json, ["name", "description", "aiDisclosure"]);
  const cached = worldStore.cachedWorlds.get(json.id);
  const ref = cached ?? createDefaultWorldRef(json);
  if (cached === undefined) {
    evictMapCache(worldStore.cachedWorlds, 10000, () => false, {
      targetSize: 8500,
      logLabel: AppDebug.debug ? "World cache cleanup" : undefined,
    });
    worldStore.cachedWorlds.set(ref.id, ref);
  } else {
    Object.assign(cached, json);
  }
  ref.$isLabs = ref.tags.includes("system_labs");
  applyFavorite("world", ref.id).catch(logFailure("Failed to apply world favorite:"));
  const userDialog = userStore.userDialog;
  if (userDialog.visible && userDialog.$location.worldId === ref.id) {
    userStore.applyUserDialogLocation();
  }
  const worldDialog = worldStore.worldDialog;
  if (worldDialog.visible && worldDialog.id === ref.id) {
    worldDialog.ref = ref;
    worldDialog.avatarScalingDisabled = ref.tags.includes("feature_avatar_scaling_disabled");
    worldDialog.focusViewDisabled = ref.tags.includes("feature_focus_view_disabled");
    instanceStore.applyWorldDialogInstances();
    if (Object.keys(worldDialog.fileAnalysis).length === 0) {
      getBundleDateSize(ref).catch(logFailure("Failed to read world bundle size:"));
    }
  }
  if (favoriteStore.localWorldFavoritesList.includes(ref.id)) {
    database.addWorldToCache(ref);
  }
  patchWorldFromEvent(ref);
  syncWorldSearchIndex(ref);
  return ref;
}

export async function preloadOwnWorlds() {
  const params: SearchWorlds["query"] = {
    n: 50,
    offset: 0,
    sort: "updated",
    order: "descending",
    releaseStatus: "all",
    user: "me",
  };
  await processBulk({
    fn: (p) => worldRequest.getWorlds(p),
    N: -1,
    params,
    handle: (args) => {
      for (const json of args.json) {
        applyWorld(json);
      }
    },
  });
}

export function removeWorldFromCache(id: string) {
  const worldStore = useWorldStore();
  worldStore.cachedWorlds.delete(id);
  removeWorldSearchIndex(id);
}
