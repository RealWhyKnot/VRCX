<template>
  <div class="flex h-full min-h-0 flex-col">
    <WidgetHeader :title="t('dashboard.widget.game_log')" icon="ri-history-line" route-name="game-log">
      <DropdownMenu v-if="configUpdater">
        <DropdownMenuTrigger as-child>
          <Button variant="ghost" size="icon-sm">
            <Settings class="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="w-48">
          <DropdownMenuCheckboxItem
            v-for="filterType in GAMELOG_TYPES"
            :key="filterType"
            :model-value="isFilterActive(filterType)"
            @select.prevent
            @update:model-value="toggleFilter(filterType)"
          >
            {{ t(`view.game_log.filters.${filterType}`) }}
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          <DropdownMenuCheckboxItem :model-value="config.showDetail || false" @select.prevent @update:model-value="toggleBooleanConfig('showDetail')">
            {{ t("dashboard.widget.config.detail") }}
          </DropdownMenuCheckboxItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </WidgetHeader>

    <div class="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
      <Table v-if="filteredData.length" class="is-compact-table table-fixed">
        <TableBody>
          <TableRow
            v-for="item in filteredData"
            :key="rowKey(item)"
            class="cursor-default hover:bg-transparent"
            :class="{ 'border-l-2 border-l-chart-4': item.isFavorite }"
          >
            <TableCell class="w-28 text-[11px] tabular-nums text-muted-foreground">
              <TooltipWrapper :content="formatExactTime(item.created_at)" side="top">
                <span>{{ formatTime(item.created_at) }}</span>
              </TooltipWrapper>
            </TableCell>
            <TableCell class="max-w-0 truncate">
              <template v-if="item.type === 'Location'">
                <div class="flex min-w-0 items-center">
                  <MapPin class="mr-1 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <div class="min-w-0 flex-1 truncate">
                    <Location
                      :location="item.location ?? ''"
                      :hint="item.worldName ?? ''"
                      :grouphint="item.groupName ?? ''"
                      enable-context-menu
                      disable-tooltip
                    />
                  </div>
                </div>
              </template>
              <template v-else-if="item.type === 'OnPlayerJoined'">
                <LogIn class="mr-1 inline-block h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span
                  class="cursor-pointer [color:var(--tag-colour,inherit)]"
                  :style="item.tagColour ? { '--tag-colour': item.tagColour } : null"
                  @click="openUser(item.userId)"
                  >{{ item.displayName }}</span
                >
                <span v-if="item.isFriend">{{ item.isFavorite ? "⭐" : "💚" }}</span>
              </template>
              <template v-else-if="item.type === 'OnPlayerLeft'">
                <LogOut class="mr-1 inline-block h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span
                  class="cursor-pointer hover:underline"
                  :class="item.tagColour ? 'text-(--tag-colour)' : 'text-muted-foreground/70'"
                  :style="item.tagColour ? { '--tag-colour': item.tagColour } : null"
                  @click="openUser(item.userId)"
                  >{{ item.displayName }}</span
                >
                <span v-if="item.isFriend">{{ item.isFavorite ? "⭐" : "💚" }}</span>
              </template>
              <template v-else-if="item.type === 'VideoPlay'">
                <Play class="mr-1 inline-block h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <TooltipWrapper
                  :content="item.videoId ? `${item.videoId}: ${item.videoName || item.videoUrl}` : item.videoName || item.videoUrl || ''"
                  side="top"
                >
                  <span>
                    <span v-if="item.videoId" class="mr-1 text-muted-foreground">{{ item.videoId }}:</span>
                    <span
                      v-if="item.videoId !== 'PopcornPalace' && !!item.videoUrl"
                      class="cursor-pointer text-muted-foreground hover:underline"
                      @click="openExternalLink(item.videoUrl)"
                      >{{ item.videoName || item.videoUrl }}</span
                    >
                    <span v-else class="text-muted-foreground">{{ item.videoName }}</span>
                  </span>
                </TooltipWrapper>
              </template>
              <template v-else-if="item.type === 'PortalSpawn'">
                <Waypoints class="mr-1 inline-block h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span class="cursor-pointer hover:underline" @click="openUser(item.userId)">{{ item.displayName }}</span>
                <span class="text-muted-foreground"> → </span>
                <div v-if="item.location" class="min-w-0 flex-1 truncate">
                  <Location :location="item.location ?? ''" :hint="item.worldName ?? ''" enable-context-menu disable-tooltip />
                </div>
                <span v-else class="text-muted-foreground">{{ item.worldName || "" }}</span>
              </template>
              <template v-else>
                <TooltipWrapper v-if="!showDetail" :content="item.data || item.message || ''" side="top">
                  <span>
                    <span>{{ item.displayName }}</span>
                    <span class="text-muted-foreground"> {{ item.type }}</span>
                  </span>
                </TooltipWrapper>
                <template v-else>
                  <span>{{ item.displayName }}</span>
                  <span class="text-muted-foreground"> {{ item.type }}</span>
                  <span v-if="item.data || item.message" class="ml-1 text-muted-foreground">&mdash; {{ item.data || item.message }}</span>
                </template>
              </template>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
      <div v-else class="flex h-full items-center justify-center text-[13px] text-muted-foreground">
        {{ t("dashboard.widget.no_data") }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { LogIn, LogOut, MapPin, Settings, Play, Waypoints } from "lucide-vue-next";

import { database } from "@/services/database";
import { showUserDialog } from "@/coordinators/user-coordinator";
import { useFriendStore } from "@/stores/friend";
import { useGameLogStore } from "@/stores/gameLog";
import { formatDateFilter } from "@/coordinators/date-coordinator";
import { openExternalLink } from "@/shared/utils/app-actions";
import { createRowKeys } from "@/shared/utils/row-keys";
import { watchState } from "@/services/watch-state";
import { logFailure } from "@/stores/log-failure";

import Button from "@/components/ui/button/Button.vue";
import DropdownMenu from "@/components/ui/dropdown-menu/DropdownMenu.vue";
import DropdownMenuCheckboxItem from "@/components/ui/dropdown-menu/DropdownMenuCheckboxItem.vue";
import DropdownMenuContent from "@/components/ui/dropdown-menu/DropdownMenuContent.vue";
import DropdownMenuSeparator from "@/components/ui/dropdown-menu/DropdownMenuSeparator.vue";
import DropdownMenuTrigger from "@/components/ui/dropdown-menu/DropdownMenuTrigger.vue";
import Location from "@/components/Location.vue";
import TooltipWrapper from "@/components/ui/tooltip/TooltipWrapper.vue";
import WidgetHeader from "./WidgetHeader.vue";
import Table from "@/components/ui/table/Table.vue";
import TableBody from "@/components/ui/table/TableBody.vue";
import TableRow from "@/components/ui/table/TableRow.vue";
import TableCell from "@/components/ui/table/TableCell.vue";
import type { GameLogRow } from "@/services/database/game-log-union";

type GameLogWidgetConfig = {
  filters?: string[];
  showDetail?: boolean;
};

type WithUndefinedValues<T> = { [K in keyof T]: T[K] | undefined };

type GameLogWidgetRow = Partial<WithUndefinedValues<GameLogRow>> & {
  isFriend?: boolean | undefined;
  isFavorite?: boolean | undefined;
  tagColour?: string | undefined;
};

const GAMELOG_TYPES = ["Location", "OnPlayerJoined", "OnPlayerLeft", "VideoPlay", "PortalSpawn", "Event", "External"];

const props = withDefaults(
  defineProps<{
    config?: GameLogWidgetConfig;
    configUpdater?: ((config: GameLogWidgetConfig) => void) | null;
  }>(),
  {
    config: () => ({}),
    configUpdater: null,
  }
);

const { t } = useI18n();
const friendStore = useFriendStore();
const gameLogStore = useGameLogStore();
const rowKey = createRowKeys();

const widgetData = shallowRef<GameLogWidgetRow[]>([]);
const maxEntries = 200;

const activeFilters = computed(() => {
  const filters = props.config.filters;
  if (filters && Array.isArray(filters) && filters.length > 0) {
    return filters;
  }
  return GAMELOG_TYPES;
});

function isFilterActive(filterType: string) {
  const filters = props.config.filters;
  if (!filters || !Array.isArray(filters) || filters.length === 0) return true;
  return filters.includes(filterType);
}

function toggleFilter(filterType: string) {
  if (!props.configUpdater) return;
  const currentFilters = props.config.filters;
  let filters: string[];
  if (!currentFilters || !Array.isArray(currentFilters) || currentFilters.length === 0) {
    filters = GAMELOG_TYPES.filter((f) => f !== filterType);
  } else if (currentFilters.includes(filterType)) {
    filters = currentFilters.filter((f) => f !== filterType);
    if (filters.length === 0) filters = [];
  } else {
    filters = [...currentFilters, filterType];
    if (filters.length === GAMELOG_TYPES.length) filters = [];
  }
  props.configUpdater({ ...props.config, filters });
}

function toggleBooleanConfig(key: "showDetail") {
  if (!props.configUpdater) return;
  props.configUpdater({ ...props.config, [key]: !props.config[key] });
}

const showDetail = computed(() => {
  return props.config.showDetail ?? false;
});

const filteredData = computed(() => {
  const filters = activeFilters.value;
  return widgetData.value.filter((item) => filters.includes(item.type ?? "")).slice(0, maxEntries);
});

async function loadInitialData() {
  try {
    const rows = await database.lookupGameLogDatabase([], []);
    widgetData.value = rows.map((row) => ({
      ...row,
      isFriend: row.userId ? friendStore.friends.has(row.userId) : false,
      isFavorite: row.userId ? friendStore.localFavoriteFriends.has(row.userId) : false,
    }));
  } catch {
    widgetData.value = [];
  }
}

watch(
  () => gameLogStore.latestGameLogEntry,
  (entry) => {
    if (!entry) return;
    const newEntry: GameLogWidgetRow = { ...entry };
    newEntry.isFriend = newEntry.userId ? friendStore.friends.has(newEntry.userId) : false;
    newEntry.isFavorite = newEntry.userId ? friendStore.localFavoriteFriends.has(newEntry.userId) : false;
    widgetData.value = [newEntry, ...widgetData.value];
    if (widgetData.value.length > maxEntries) {
      widgetData.value = widgetData.value.slice(0, maxEntries);
    }
  }
);

watch(
  () => watchState.isLoggedIn,
  (isLoggedIn) => {
    if (isLoggedIn) {
      void loadInitialData().catch(logFailure("Failed to load game log widget data"));
    } else {
      widgetData.value = [];
    }
  },
  { flush: "sync" }
);

onMounted(() => {
  if (watchState.isLoggedIn) {
    void loadInitialData().catch(logFailure("Failed to load game log widget data"));
  }
});

function formatTime(dateStr: string | null | undefined) {
  return formatDateFilter(dateStr ?? null, "short");
}

function formatExactTime(dateStr: string | null | undefined) {
  return formatDateFilter(dateStr ?? null, "long");
}

function openUser(userId: string | null | undefined) {
  if (userId) {
    showUserDialog(userId);
  }
}

defineExpose({ GAMELOG_TYPES });
</script>
