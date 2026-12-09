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
      <div class="mb-2 flex min-w-0 flex-col gap-2">
        <div class="flex min-w-0 items-center gap-2">
          <InstanceBrowserViewToggle :model-value="view" @update:model-value="pickView" />
          <div class="ml-auto flex min-w-0 items-center gap-1.5">
            <Button v-if="hasActiveFilters" variant="ghost" size="sm" class="shrink-0" data-testid="clear-filters" @click="resetFilters">
              <X />
              {{ t("common.actions.clear") }}
            </Button>
            <InputGroupField
              v-model="searchText"
              size="sm"
              clearable
              :maxlength="100"
              :placeholder="t('view.tools.instance_browser.search_placeholder')"
              class="w-48 min-w-0 sm:w-56"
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

        <div v-if="source === 'discover'" class="flex min-w-0 flex-wrap items-center gap-1.5">
          <Select :model-value="filters.mode" @update:model-value="(value) => setChoice('mode', value)">
            <SelectTrigger size="sm" class="min-w-24 shrink-0"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem v-for="mode in DISCOVER_MODES" :key="mode" :value="mode">{{ t(`view.tools.instance_browser.mode_${mode}`) }}</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <Select :model-value="filters.region || ANY" @update:model-value="(value) => setChoice('region', value)">
            <SelectTrigger size="sm" class="max-w-40 min-w-24 shrink-0" data-testid="filter-region">
              <SelectValue>
                <span v-if="filters.region" :class="['flags', filters.region, 'shrink-0']" />
                <span class="truncate">{{ filters.region ? regionName(filters.region, t) : t("view.tools.instance_browser.any_region") }}</span>
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem :value="ANY">{{ t("view.tools.instance_browser.any_region") }}</SelectItem>
                <SelectItem v-for="region in DISCOVER_REGIONS" :key="region" :value="region">
                  <span :class="['flags', region]" />
                  {{ regionName(region, t) }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <Select :model-value="filters.platform || ANY" @update:model-value="(value) => setChoice('platform', value)">
            <SelectTrigger size="sm" class="max-w-40 min-w-24 shrink-0"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem :value="ANY">{{ t("view.tools.instance_browser.any_platform") }}</SelectItem>
                <SelectItem v-for="platform in DISCOVER_PLATFORMS" :key="platform" :value="platform">
                  {{ t(`view.tools.instance_browser.platform_${platform}`) }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <Select :model-value="filters.categoryId || ANY" @update:model-value="(value) => setChoice('categoryId', value)">
            <SelectTrigger size="sm" class="max-w-40 min-w-24 shrink-0">
              <SelectValue>
                <span class="truncate">{{ categoryName(filters.categoryId) || t("view.tools.instance_browser.any_category") }}</span>
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem :value="ANY">{{ t("view.tools.instance_browser.any_category") }}</SelectItem>
                <SelectItem v-for="category in instanceCategories" :key="category.id" :value="category.id">{{ category.name }}</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <Select multiple :model-value="filters.vibeIds" @update:model-value="setVibes">
            <SelectTrigger size="sm" class="max-w-48 min-w-24 shrink-0" data-testid="filter-vibes">
              <SelectValue>
                <span class="truncate">{{ vibeNames(filters.vibeIds) || t("view.tools.instance_browser.any_vibe") }}</span>
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem
                  v-for="vibe in instanceVibes"
                  :key="vibe.id"
                  :value="vibe.id"
                  :disabled="isVibeLocked(vibe.id)"
                  :data-testid="`filter-vibe-${vibe.id}`"
                >
                  {{ vibe.title }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <InputGroupField
            :model-value="filters.minOccupants || ''"
            type="number"
            size="sm"
            clearable
            :min="0"
            :max="DISCOVER_MAX_OCCUPANTS"
            class="w-28 min-w-0 shrink-0"
            :placeholder="t('view.tools.instance_browser.min_people')"
            data-testid="filter-min-occupants"
            @update:model-value="setMinOccupants"
          />
          <Toggle
            variant="outline"
            size="sm"
            class="shrink-0 px-2.5"
            :model-value="filters.isGroupHosted"
            data-testid="filter-group-hosted"
            @update:model-value="setGroupHosted"
          >
            {{ t("view.tools.instance_browser.group_hosted") }}
          </Toggle>
          <Toggle
            variant="outline"
            size="sm"
            class="shrink-0 px-2.5"
            :model-value="filters.isTrendingOnly"
            data-testid="filter-trending-only"
            @update:model-value="setTrendingOnly"
          >
            {{ t("view.tools.instance_browser.trending_only") }}
          </Toggle>
        </div>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto">
        <div v-if="isLoading && !visibleInstances.length" class="flex h-full items-center justify-center">
          <Spinner class="text-2xl" />
        </div>
        <template v-else-if="visibleInstances.length > 0">
          <ItemGroup class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))] gap-3">
            <ContextMenu v-for="instance in visibleInstances" :key="instance.location">
              <ContextMenuTrigger as-child>
                <Item variant="outline" size="sm" class="flex-col flex-nowrap items-stretch overflow-hidden p-3" data-testid="instance-card">
                  <ItemHeader class="relative w-full shrink-0 basis-auto">
                    <img
                      v-if="instance.worldImageUrl"
                      :src="instance.worldImageUrl"
                      :alt="instance.worldName"
                      loading="lazy"
                      class="aspect-video w-full cursor-pointer rounded-lg object-cover"
                      @click="openWorld(instance)"
                    />
                    <div
                      v-else
                      class="flex aspect-video w-full cursor-pointer items-center justify-center rounded-lg bg-muted text-muted-foreground"
                      @click="openWorld(instance)"
                    >
                      <Globe class="size-6" />
                    </div>
                    <span
                      class="absolute top-2 right-2 inline-flex items-center gap-1 rounded-md bg-background/80 px-1.5 py-0.5 text-xs font-medium text-foreground tabular-nums backdrop-blur-sm"
                    >
                      <Users class="size-3" />
                      {{ occupancyText(instance) }}
                    </span>
                  </ItemHeader>
                  <ItemContent class="w-full min-w-0 flex-1">
                    <TooltipWrapper side="top" :content="instance.description || instance.worldName" content-class="max-w-80 break-words">
                      <ItemTitle class="block w-full cursor-pointer truncate hover:underline" data-testid="world-title" @click="openWorld(instance)">
                        {{ instance.worldName }}
                      </ItemTitle>
                    </TooltipWrapper>
                    <p
                      v-if="instance.displayName"
                      class="truncate text-xs text-muted-foreground"
                      :title="instance.displayName"
                      data-testid="instance-display-name"
                    >
                      {{ instance.displayName }}
                    </p>
                    <div v-if="instance.worldAuthorName" class="flex min-w-0 items-center text-xs text-muted-foreground">
                      <button
                        v-if="worldAuthorId(instance)"
                        type="button"
                        class="max-w-full cursor-pointer truncate rounded-sm text-left font-medium text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                        :title="instance.worldAuthorName"
                        data-testid="world-author"
                        @click.stop="showUserDialog(worldAuthorId(instance))"
                      >
                        {{ instance.worldAuthorName }}
                      </button>
                      <span v-else class="truncate" :title="instance.worldAuthorName" data-testid="world-author">
                        {{ instance.worldAuthorName }}
                      </span>
                    </div>
                    <div class="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground tabular-nums" data-testid="instance-meta">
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
                    <InstanceFaces
                      :faces="facesFor(instance.location).faces"
                      :hidden-count="facesFor(instance.location).hiddenCount"
                      :owners="owners"
                      @pick="pickFace"
                      @peek="peekFace"
                    />
                    <div v-if="instance.ownerName || instance.ownerId" class="flex min-h-8 min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                      <img v-if="instance.ownerIconUrl" :src="instance.ownerIconUrl" alt="" loading="lazy" class="size-4 shrink-0 rounded-full object-cover" />
                      <button
                        v-if="isClickableOwner(instance.ownerId)"
                        type="button"
                        class="min-w-0 cursor-pointer truncate rounded-sm text-left font-medium text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                        :title="instance.ownerName || instance.ownerId"
                        data-testid="instance-owner"
                        @click.stop="openOwner(instance.ownerId)"
                      >
                        {{ instance.ownerName || instance.ownerId }}
                      </button>
                      <span v-else-if="instance.ownerName" class="min-w-0 truncate" :title="instance.ownerName" data-testid="instance-owner">
                        {{ instance.ownerName }}
                      </span>
                      <TooltipWrapper v-if="instance.ownerId" side="top" :content="t('view.tools.instance_browser.creator_history')">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          class="ml-auto shrink-0 rounded-full text-muted-foreground hover:text-foreground"
                          :aria-label="t('view.tools.instance_browser.creator_history')"
                          data-testid="creator-history"
                          @click.stop="openCreatorSightings(instance)"
                        >
                          <History />
                        </Button>
                      </TooltipWrapper>
                    </div>
                    <div class="mt-auto flex gap-1.5 pt-1">
                      <Button size="sm" variant="outline" class="min-w-0 flex-1" data-testid="launch" @click="launch(instance)">
                        <LogIn />
                        <span class="truncate">{{ t("view.tools.instance_browser.launch") }}</span>
                      </Button>
                      <Button size="sm" variant="outline" class="min-w-0 flex-1" data-testid="invite" @click="inviteMe(instance)">
                        <Mail />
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
        <DataTableEmpty v-else :type="hasActiveFilters ? 'nomatch' : 'nodata'" />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { Globe, History, LogIn, Mail, RefreshCw, Users, X } from "lucide-vue-next";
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
import Toggle from "@/components/ui/toggle/Toggle.vue";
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
import {
  DISCOVER_MAX_OCCUPANTS,
  DISCOVER_MAX_VIBES,
  DISCOVER_MODES,
  DISCOVER_PLATFORMS,
  DISCOVER_REGIONS,
  type DiscoveredInstance,
} from "@/shared/utils/instance-discovery";
import { peopleNamesAt, type InstanceFace } from "@/shared/utils/instance-faces";
import { parseLocation, translateAccessType } from "@/shared/utils/location-parser";
import { regionName } from "@/shared/utils/region";
import { useInstanceStore } from "@/stores/instance";
import { useInviteStore } from "@/stores/invite";
import { useLaunchStore } from "@/stores/launch";
import { logError } from "@/stores/vrcx-messages";
import { useWorldStore } from "@/stores/world";
import InstanceFaces from "../../components/InstanceFaces.vue";
import { useInstanceFaces, useKnownFaces } from "../../composables/use-instance-faces";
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

function isVibeLocked(vibeId: string): boolean {
  return filters.value.vibeIds.length >= DISCOVER_MAX_VIBES && !filters.value.vibeIds.includes(vibeId);
}

function categoryName(categoryId: string): string {
  return instanceCategories.value.find((category) => category.id === categoryId)?.name ?? "";
}

function vibeNames(vibeIds: string[]): string {
  return vibeIds
    .map((vibeId) => instanceVibes.value.find((vibe) => vibe.id === vibeId)?.title ?? "")
    .filter((title) => title !== "")
    .join(", ");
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
