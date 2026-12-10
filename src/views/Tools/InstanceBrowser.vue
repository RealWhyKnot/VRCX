<template>
  <div class="x-container flex flex-col overflow-hidden">
    <KeepAlive>
      <InstanceSightings v-if="isSightings">
        <template #leading>
          <InstanceBrowserViewToggle :model-value="view" @update:model-value="pickView" />
        </template>
      </InstanceSightings>
    </KeepAlive>
    <template v-if="!isSightings">
      <div class="mb-2 flex min-w-0 flex-wrap items-center gap-2">
        <InstanceBrowserViewToggle :model-value="view" @update:model-value="pickView" />
        <div class="ml-auto flex min-w-fit flex-1 flex-wrap items-center justify-end gap-1.5">
          <Select v-if="source === 'discover'" :model-value="filters.mode" @update:model-value="(value) => setChoice('mode', value)">
            <SelectTrigger size="sm" class="shrink-0" data-testid="filter-mode"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem v-for="mode in DISCOVER_MODES" :key="mode" :value="mode">{{ t(`view.tools.instance_browser.mode_${mode}`) }}</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <InputGroupField
            v-model="searchText"
            size="sm"
            clearable
            :maxlength="100"
            :placeholder="t('view.tools.instance_browser.search_placeholder')"
            class="min-w-36 max-w-56 flex-1"
          />
          <InstanceBrowserFilters
            v-if="source === 'discover'"
            :filters="filters"
            :categories="instanceCategories"
            :vibes="instanceVibes"
            @choose="setChoice"
            @vibes="setVibes"
            @min-occupants="setMinOccupants"
            @group-hosted="setGroupHosted"
            @trending-only="setTrendingOnly"
            @reset="resetPanel"
          />
          <TooltipWrapper side="bottom" :content="t('view.tools.instance_browser.refresh')">
            <Button
              class="shrink-0 rounded-full"
              size="icon-sm"
              variant="ghost"
              :aria-label="t('view.tools.instance_browser.refresh')"
              :disabled="isLoading"
              data-testid="refresh"
              @click="reload"
            >
              <Spinner v-if="isLoading" />
              <RefreshCw v-else />
            </Button>
          </TooltipWrapper>
        </div>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto">
        <div v-if="isLoading && !visibleInstances.length" class="flex h-full items-center justify-center">
          <Spinner class="text-2xl" />
        </div>
        <template v-else-if="visibleInstances.length > 0">
          <ItemGroup class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,200px),1fr))] gap-3">
            <ContextMenu v-for="instance in visibleInstances" :key="instance.location">
              <ContextMenuTrigger as-child>
                <Item variant="outline" size="sm" class="flex-col flex-nowrap items-stretch gap-0 overflow-hidden p-0" data-testid="instance-card">
                  <ItemHeader class="relative w-full shrink-0 basis-auto">
                    <button
                      type="button"
                      class="block w-full cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                      :aria-label="instance.worldName"
                      data-testid="world-thumbnail"
                      @click="openWorld(instance)"
                    >
                      <img
                        v-if="instance.worldImageUrl"
                        :src="instance.worldImageUrl"
                        alt=""
                        loading="lazy"
                        class="aspect-[2/1] w-full object-cover transition-opacity duration-150 hover:opacity-90"
                      />
                      <span v-else class="flex aspect-[2/1] w-full items-center justify-center bg-muted text-muted-foreground">
                        <Globe class="size-6" />
                      </span>
                    </button>
                    <span
                      class="pointer-events-none absolute top-2 right-2 inline-flex items-center gap-1 rounded-md bg-background/80 px-1.5 py-0.5 text-xs font-medium text-foreground tabular-nums backdrop-blur-sm"
                    >
                      <Users class="size-3" />
                      {{ occupancyText(instance) }}
                    </span>
                  </ItemHeader>
                  <ItemContent class="w-full min-w-0 flex-1 gap-0 p-3 pt-2">
                    <TooltipWrapper side="top" :content="instance.description || instance.worldName" content-class="max-w-80 break-words">
                      <ItemTitle class="block w-full cursor-pointer truncate hover:underline" data-testid="world-title" @click="openWorld(instance)">
                        {{ instance.worldName }}
                      </ItemTitle>
                    </TooltipWrapper>
                    <div class="flex min-h-6 min-w-0 items-center gap-1.5 text-xs text-muted-foreground tabular-nums" data-testid="instance-meta">
                      <button
                        v-if="worldAuthorId(instance)"
                        type="button"
                        class="min-h-6 min-w-0 cursor-pointer truncate rounded-sm text-left outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                        :title="instance.worldAuthorName"
                        data-testid="world-author"
                        @click.stop="showUserDialog(worldAuthorId(instance))"
                      >
                        {{ instance.worldAuthorName }}
                      </button>
                      <span v-else-if="instance.worldAuthorName" class="min-w-0 truncate" :title="instance.worldAuthorName" data-testid="world-author">
                        {{ instance.worldAuthorName }}
                      </span>
                      <span v-if="instance.worldAuthorName && (instance.region || metadataSummary(instance))" class="shrink-0" aria-hidden="true">·</span>
                      <RegionFlag v-if="instance.region" :region="instance.region" class="shrink-0" />
                      <span v-if="metadataSummary(instance)" class="min-w-0 truncate" :title="metadataSummary(instance)">
                        {{ metadataSummary(instance) }}
                      </span>
                      <span v-if="instance.isFull" class="shrink-0 font-medium text-destructive" data-testid="instance-full">
                        {{ t("view.tools.instance_browser.full") }}
                      </span>
                      <span v-if="instance.queueSize > 0" class="shrink-0" data-testid="instance-queue">
                        {{ t("view.tools.instance_browser.queue", { count: instance.queueSize }) }}
                      </span>
                    </div>
                    <div
                      v-if="isClickableOwner(instance.ownerId) || instance.ownerName || instance.displayName"
                      class="flex min-h-6 min-w-0 items-center gap-1.5 text-xs text-muted-foreground"
                    >
                      <img v-if="instance.ownerIconUrl" :src="instance.ownerIconUrl" alt="" loading="lazy" class="size-4 shrink-0 rounded-full object-cover" />
                      <button
                        v-if="isClickableOwner(instance.ownerId)"
                        type="button"
                        class="min-h-6 min-w-0 cursor-pointer truncate rounded-sm text-left font-medium text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                        :title="instance.ownerName || instance.ownerId"
                        data-testid="instance-owner"
                        @click.stop="openOwner(instance.ownerId)"
                      >
                        {{ instance.ownerName || instance.ownerId }}
                      </button>
                      <span
                        v-else-if="instance.ownerName"
                        class="min-w-0 truncate font-medium text-foreground"
                        :title="instance.ownerName"
                        data-testid="instance-owner"
                      >
                        {{ instance.ownerName }}
                      </span>
                      <span v-if="instance.displayName && (isClickableOwner(instance.ownerId) || instance.ownerName)" class="shrink-0" aria-hidden="true">
                        ·
                      </span>
                      <span v-if="instance.displayName" class="min-w-0 flex-1 truncate" :title="instance.displayName" data-testid="instance-display-name">{{
                        instance.displayName
                      }}</span>
                    </div>
                    <InstanceFaces
                      class="mt-1"
                      :faces="facesFor(instance.location).faces"
                      :hidden-count="facesFor(instance.location).hiddenCount"
                      :owners="owners"
                      @pick="pickFace"
                      @peek="peekFace"
                    />
                    <div class="mt-auto flex gap-1.5 pt-2">
                      <Button size="sm" class="min-w-0 flex-1 gap-1 bg-primary/90 px-2 text-xs hover:bg-primary" data-testid="launch" @click="launch(instance)">
                        <LogIn class="size-3.5 shrink-0" />
                        <span class="truncate">{{ t("view.tools.instance_browser.launch") }}</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        class="min-w-0 flex-1 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                        data-testid="invite"
                        @click="inviteMe(instance)"
                      >
                        <Mail class="size-3.5 shrink-0" />
                        <span class="truncate">{{ t("view.tools.instance_browser.invite_me") }}</span>
                      </Button>
                    </div>
                  </ItemContent>
                </Item>
              </ContextMenuTrigger>
              <ContextMenuContent>
                <ContextMenuItem data-testid="context-launch" @click="launch(instance)">
                  <LogIn class="size-4" />
                  {{ t("view.tools.instance_browser.launch") }}
                </ContextMenuItem>
                <ContextMenuItem data-testid="context-invite" @click="inviteMe(instance)">
                  <Mail class="size-4" />
                  {{ t("view.tools.instance_browser.invite_me") }}
                </ContextMenuItem>
                <ContextMenuItem v-if="instance.ownerId" data-testid="creator-history" @click="openCreatorSightings(instance)">
                  <History class="size-4" />
                  {{ t("view.tools.instance_browser.creator_history") }}
                </ContextMenuItem>
                <ContextMenuSeparator />
                <WorldActionMenuItems
                  :can-open-instance-in-game="canOpenInstanceInGame"
                  :show-share="true"
                  :show-previous-instances="true"
                  @view-details="openWorld(instance)"
                  @share="shareWorld(instance)"
                  @new-instance="openWorld(instance)"
                  @self-invite="newInstanceSelfInvite(instance)"
                  @show-previous-instances="showPreviousInstances(instance)"
                />
              </ContextMenuContent>
            </ContextMenu>
          </ItemGroup>
          <div v-if="hasMore" class="my-3 flex justify-center">
            <Button size="sm" variant="outline" :disabled="isLoading" data-testid="load-more" @click="more">
              {{ t("view.tools.instance_browser.load_more") }}
            </Button>
          </div>
        </template>
        <div v-else-if="hasLoadFailed" class="flex h-full flex-col items-center justify-center gap-3 text-sm text-muted-foreground" data-testid="load-failed">
          <span>{{ t("view.tools.instance_browser.load_failed") }}</span>
          <Button size="sm" variant="outline" :disabled="isLoading" data-testid="retry" @click="reload">
            {{ t("common.actions.retry") }}
          </Button>
        </div>
        <div v-else class="flex h-full flex-col items-center justify-center gap-3">
          <DataTableEmpty :type="hasActiveFilters ? 'nomatch' : 'nodata'" />
          <Button v-if="hasActiveFilters" size="sm" variant="outline" data-testid="clear-filters" @click="resetFilters">
            {{ t("view.tools.instance_browser.clear_filters") }}
          </Button>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { Globe, History, LogIn, Mail, RefreshCw, Users } from "lucide-vue-next";
import { computed, onActivated, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { toast } from "vue-sonner";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import Button from "@/components/ui/button/Button.vue";
import ContextMenu from "@/components/ui/context-menu/ContextMenu.vue";
import ContextMenuContent from "@/components/ui/context-menu/ContextMenuContent.vue";
import ContextMenuItem from "@/components/ui/context-menu/ContextMenuItem.vue";
import ContextMenuSeparator from "@/components/ui/context-menu/ContextMenuSeparator.vue";
import ContextMenuTrigger from "@/components/ui/context-menu/ContextMenuTrigger.vue";
import DataTableEmpty from "@/components/ui/data-table/DataTableEmpty.vue";
import InputGroupField from "@/components/ui/input-group/InputGroupField.vue";
import Item from "@/components/ui/item/Item.vue";
import ItemContent from "@/components/ui/item/ItemContent.vue";
import ItemGroup from "@/components/ui/item/ItemGroup.vue";
import ItemHeader from "@/components/ui/item/ItemHeader.vue";
import ItemTitle from "@/components/ui/item/ItemTitle.vue";
import Select from "@/components/ui/select/Select.vue";
import SelectContent from "@/components/ui/select/SelectContent.vue";
import SelectGroup from "@/components/ui/select/SelectGroup.vue";
import SelectItem from "@/components/ui/select/SelectItem.vue";
import SelectTrigger from "@/components/ui/select/SelectTrigger.vue";
import SelectValue from "@/components/ui/select/SelectValue.vue";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import TooltipWrapper from "@/components/ui/tooltip/TooltipWrapper.vue";
import RegionFlag from "@/components/RegionFlag.vue";
import WorldActionMenuItems from "@/components/WorldActionMenuItems.vue";
import { instanceRequest } from "@/api/instance";
import { showGroupDialog } from "@/coordinators/group-dialog-coordinator";
import { openInstanceLog } from "@/coordinators/instance-log-coordinator";
import { runNewInstanceSelfInviteFlow } from "@/coordinators/invite-coordinator";
import { showUserDialog } from "@/coordinators/user-coordinator";
import { showWorldDialog } from "@/coordinators/world-coordinator";
import { accessTypeLocaleKeyMap } from "@/shared/constants/access-type";
import { copyToClipboard } from "@/shared/utils/app-actions";
import { DISCOVER_MODES, createDiscoverFilters, type DiscoveredInstance } from "@/shared/utils/instance-discovery";
import { peopleNamesAt, type InstanceFace } from "@/shared/utils/instance-faces";
import { parseLocation, translateAccessType } from "@/shared/utils/location-parser";
import { useInstanceStore } from "@/stores/instance";
import { useInviteStore } from "@/stores/invite";
import { useLaunchStore } from "@/stores/launch";
import { logError } from "@/stores/vrcx-messages";
import { useWorldStore } from "@/stores/world";
import InstanceFaces from "../../components/InstanceFaces.vue";
import { useInstanceFaces, useKnownFaces } from "../../composables/use-instance-faces";
import InstanceBrowserFilters from "./components/InstanceBrowserFilters.vue";
import InstanceBrowserViewToggle from "./components/InstanceBrowserViewToggle.vue";
import InstanceSightings from "./components/InstanceSightings.vue";
import { useInstanceBrowser, type InstanceBrowserView } from "./composables/use-instance-browser";

defineOptions({ name: "InstanceBrowserView" });

const ANY = "any";

const { t } = useI18n();
const instanceStore = useInstanceStore();
const { instanceCategories, instanceVibes } = storeToRefs(instanceStore);
const { canOpenInstanceInGame } = storeToRefs(useInviteStore());
const launchStore = useLaunchStore();
const worldStore = useWorldStore();

const knownFaces = useKnownFaces();

function peopleAt(instance: DiscoveredInstance): string[] {
  return peopleNamesAt(instance, knownFaces.friendsByLocation.value.get(instance.location) ?? [], knownFaces.faceIndex.value, knownFaces.owners);
}

const {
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
} = useInstanceBrowser(peopleAt);

const { facesFor, identify, peek, owners } = useInstanceFaces(visibleInstances);

function pickFace(face: InstanceFace) {
  void identify(face).catch(logError);
}

function peekFace(face: InstanceFace) {
  void peek(face).catch(logError);
}

const route = useRoute();
const router = useRouter();
const isSightings = ref(false);
const view = computed<InstanceBrowserView>(() => (isSightings.value ? "sightings" : source.value));

watch(
  () => (route.name === "instance-browser" ? route.query["view"] === "sightings" : isSightings.value),
  (isNowSightings) => {
    isSightings.value = isNowSightings;
  },
  { immediate: true }
);

function loadDiscover() {
  void instanceStore.loadInstanceCategoriesAndVibes().catch(logError);
  reload();
}

watch(isSightings, (isNowSightings) => {
  if (!isNowSightings && instances.value.length === 0 && !isLoading.value) {
    loadDiscover();
  }
});

onActivated(() => {
  if (!isSightings.value) {
    loadDiscover();
  }
});

function pickView(next: InstanceBrowserView) {
  if (next === "sightings") {
    void router.replace({ name: "instance-browser", query: { view: "sightings" } }).catch(logError);
    return;
  }
  if (isSightings.value) {
    void router.replace({ name: "instance-browser" }).catch(logError);
  }
  void setSource(next).catch(logError);
}

function reload() {
  void refresh().catch(logError);
}

function more() {
  void loadMore().catch(logError);
}

function setChoice(key: "mode" | "region" | "platform" | "categoryId", value: unknown) {
  const choice = typeof value === "string" && value !== ANY ? value : "";
  if (key === "mode") {
    filters.value.mode = DISCOVER_MODES.find((mode) => mode === choice) ?? "active";
    return;
  }
  filters.value[key] = choice;
}

function setGroupHosted(isGroupHosted: boolean) {
  filters.value.isGroupHosted = isGroupHosted;
}

function setTrendingOnly(isTrendingOnly: boolean) {
  filters.value.isTrendingOnly = isTrendingOnly;
}

function resetPanel() {
  filters.value = { ...createDiscoverFilters(), mode: filters.value.mode };
}

function categoryName(categoryId: string): string {
  return instanceCategories.value.find((category) => category.id === categoryId)?.name ?? "";
}

function accessLabel(accessType: string): string {
  return translateAccessType(accessType, t, accessTypeLocaleKeyMap);
}

function occupancyText(instance: DiscoveredInstance): string {
  return instance.capacity > 0 ? `${instance.userCount}/${instance.capacity}` : String(instance.userCount);
}

function metadataSummary(instance: DiscoveredInstance): string {
  return [instance.accessType ? accessLabel(instance.accessType) : "", categoryName(instance.categoryId)].filter(Boolean).join(" · ");
}

function worldAuthorId(instance: DiscoveredInstance): string {
  const id = instance.worldAuthorId !== "" ? instance.worldAuthorId : (worldStore.cachedWorlds.get(instance.worldId)?.authorId ?? "");
  return id.startsWith("usr_") ? id : "";
}

function isClickableOwner(ownerId: string): boolean {
  return ownerId.startsWith("usr_") || ownerId.startsWith("grp_");
}

function openOwner(ownerId: string) {
  if (ownerId.startsWith("usr_")) {
    showUserDialog(ownerId);
  } else if (ownerId.startsWith("grp_")) {
    showGroupDialog(ownerId);
  }
}

function openCreatorSightings(instance: DiscoveredInstance) {
  if (!instance.ownerId) {
    return;
  }
  openInstanceLog(instance.ownerName ? { creator: instance.ownerId, creatorName: instance.ownerName } : { creator: instance.ownerId });
}

function openWorld(instance: DiscoveredInstance) {
  showWorldDialog(instance.location || instance.worldId, instance.shortName || null);
}

function shareWorld(instance: DiscoveredInstance) {
  if (!instance.worldId) {
    return;
  }
  copyToClipboard(`https://vrchat.com/home/world/${instance.worldId}`, t("message.world.url_copied"));
}

function newInstanceSelfInvite(instance: DiscoveredInstance) {
  if (!instance.worldId) {
    return;
  }
  runNewInstanceSelfInviteFlow(instance.worldId);
}

function showPreviousInstances(instance: DiscoveredInstance) {
  if (!instance.location) {
    return;
  }
  instanceStore.showPreviousInstancesInfoDialog(instance.location);
}

function launch(instance: DiscoveredInstance) {
  void launchStore.showLaunchDialog(instance.location, instance.shortName || null).catch(logError);
}

function inviteMe(instance: DiscoveredInstance) {
  const parsed = parseLocation(instance.location);
  if (!parsed.isRealInstance) {
    return;
  }
  const target = instance.shortName
    ? { worldId: parsed.worldId, instanceId: parsed.instanceId, shortName: instance.shortName }
    : { worldId: parsed.worldId, instanceId: parsed.instanceId };
  void instanceRequest
    .selfInvite(target)
    .then(() => {
      toast.success(t("message.invite.self_sent"));
    })
    .catch(logError);
}
</script>
