<template>
  <div ref="gameLogRef" class="x-container x-container-auto-height w-full max-w-full min-w-0 overflow-x-hidden">
    <template v-if="sessionsViewMode === 'sessions'">
      <GameLogSessions>
        <template #leading>
          <GameLogViewToggle :mode="sessionsViewMode" @change="handleViewModeChange" />
        </template>
      </GameLogSessions>
    </template>

    <GameLogSightings v-else-if="sessionsViewMode === 'sightings'">
      <template #leading>
        <GameLogViewToggle :mode="sessionsViewMode" @change="handleViewModeChange" />
      </template>
    </GameLogSightings>

    <template v-else>
      <DataTableLayout
        class="w-full max-w-full min-w-0 overflow-hidden"
        :table="table"
        :loading="gameLogTable.loading"
        auto-height
        :page-sizes="pageSizes"
        :total-items="totalItems"
        :on-page-size-change="handlePageSizeChange"
      >
        <template #toolbar>
          <LogTableToolbar>
            <template #leading>
              <GameLogViewToggle :mode="sessionsViewMode" @change="handleViewModeChange" />
              <FavoritesOnlyToggle :is-active="gameLogTable.vip" @update="setFavoritesOnly" />
            </template>
            <template #filters>
              <Select multiple :model-value="Array.isArray(gameLogTable.filter) ? gameLogTable.filter : []" @update:model-value="handleGameLogFilterChange">
                <SelectTrigger size="sm" class="min-w-28 max-w-full flex-1">
                  <SelectValue :placeholder="t('view.game_log.filter_placeholder')" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem v-for="type in gameLogFilterTypes" :key="type" :value="type">
                      {{ t("view.game_log.filters." + type) }}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              <InputGroupField
                :model-value="entityCreatorDisplay"
                :maxlength="100"
                :placeholder="t('view.game_log.creator_placeholder')"
                size="sm"
                class="w-32 max-w-full min-w-0 shrink-0"
                clearable
                data-testid="gamelog-filter-creator"
                @update:model-value="handleCreatorInput"
                @keyup.enter="entityDebounce.commitNow"
              />
              <InputGroupField
                :model-value="entityParticipantDisplay"
                :maxlength="100"
                :placeholder="t('view.game_log.participant_placeholder')"
                size="sm"
                class="w-32 max-w-full min-w-0 shrink-0"
                clearable
                data-testid="gamelog-filter-participant"
                @update:model-value="handleParticipantInput"
                @keyup.enter="entityDebounce.commitNow"
              />
              <Button v-if="hasEntityFilters" variant="ghost" size="sm" data-testid="gamelog-filter-clear" @click="clearEntityFilters">
                <X class="size-4" />
                {{ t("view.game_log.clear_filters") }}
              </Button>
            </template>
            <template #search>
              <InputGroupField
                v-model="gameLogTable.search"
                size="sm"
                class="min-w-32 max-w-full flex-[0.4]"
                :placeholder="t('view.game_log.search_placeholder')"
                clearable
                @keyup.enter="lookupGameLog"
                @change="lookupGameLog"
              />
            </template>
          </LogTableToolbar>
        </template>
      </DataTableLayout>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, watch } from "vue";
import { useRoute } from "vue-router";
import Button from "@/components/ui/button/Button.vue";
import InputGroupField from "@/components/ui/input-group/InputGroupField.vue";
import Select from "@/components/ui/select/Select.vue";
import SelectContent from "@/components/ui/select/SelectContent.vue";
import SelectGroup from "@/components/ui/select/SelectGroup.vue";
import SelectItem from "@/components/ui/select/SelectItem.vue";
import SelectTrigger from "@/components/ui/select/SelectTrigger.vue";
import SelectValue from "@/components/ui/select/SelectValue.vue";
import { X } from "lucide-vue-next";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";

import { useGameLogStore } from "../../stores/gameLog";
import { useModalStore } from "../../stores/modal";
import { logFailure } from "../../stores/log-failure";
import type { GameLogEntry } from "../../stores/gameLog/types";
import DataTableLayout from "../../components/ui/data-table/DataTableLayout.vue";
import FavoritesOnlyToggle from "../../components/ui/data-table/FavoritesOnlyToggle.vue";
import LogTableToolbar from "../../components/ui/data-table/LogTableToolbar.vue";
import { createColumns } from "./columns.tsx";
import { database } from "../../services/database";
import { usePagedDataTable } from "../../composables/use-paged-data-table";
import { createTableRowIds } from "../../shared/utils/row-keys";
import { useEntityFilterInputs } from "./composables/use-entity-filter-inputs";
import GameLogSessions from "./components/GameLogSessions.vue";
import GameLogSightings from "./components/GameLogSightings.vue";
import GameLogViewToggle from "./components/GameLogViewToggle.vue";
import type { SessionsViewMode } from "../../stores/gameLog/types";

const gameLogStore = useGameLogStore();
const { gameLogTableLookup, setSessionsViewMode } = gameLogStore;
const { gameLogTable, gameLogTableData, sessionsViewMode, entityCreatorDisplay, entityParticipantDisplay } = storeToRefs(gameLogStore);
const modalStore = useModalStore();

function readNonEmptyText(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function getGameLogCreatedAt(row: GameLogEntry): string {
  return (
    readNonEmptyText(row.created_at) ??
    readNonEmptyText("createdAt" in row ? row.createdAt : undefined) ??
    readNonEmptyText("dt" in row ? row.dt : undefined) ??
    ""
  );
}

const { t } = useI18n();

function deleteGameLogEntryPrompt(row: GameLogEntry) {
  void modalStore
    .confirm({
      description: t("confirm.delete_log"),
      title: t("common.actions.confirm"),
    })
    .then(({ ok }) => {
      if (ok) {
        deleteGameLogEntry(row);
      }
    })
    .catch(logFailure("Failed to confirm game log deletion:"));
}

function deleteGameLogEntry(row: GameLogEntry) {
  const index = gameLogTableData.value.findIndex((entry) => entry === row);
  if (index !== -1) {
    gameLogTableData.value = [...gameLogTableData.value.slice(0, index), ...gameLogTableData.value.slice(index + 1)];
  }
  database.deleteGameLogEntry({
    type: row.type,
    created_at: row.created_at,
    videoUrl: row.videoUrl ?? null,
    location: row.location ?? null,
    data: row.data ?? null,
    message: row.message ?? null,
    resourceUrl: row.resourceUrl ?? null,
  });
}

const columns = createColumns({
  getCreatedAt: getGameLogCreatedAt,
  onDelete: deleteGameLogEntry,
  onDeletePrompt: deleteGameLogEntryPrompt,
});

const gameLogFilterTypes = ["Location", "OnPlayerJoined", "OnPlayerLeft", "VideoPlay", "Event", "External", "StringLoad", "ImageLoad"] as const;

function lookupGameLog() {
  void gameLogTableLookup().catch(logFailure("Failed to look up game log table:"));
}

const hasEntityFilters = computed(() => Boolean(gameLogTable.value.creator.trim() || gameLogTable.value.participant.trim()));
const entityDebounce = useEntityFilterInputs(lookupGameLog);

function handleCreatorInput(value: unknown) {
  const text = typeof value === "string" ? value : "";
  gameLogStore.setEntityFilterInput("creator", text);
  entityDebounce.schedule(text);
}

function handleParticipantInput(value: unknown) {
  const text = typeof value === "string" ? value : "";
  gameLogStore.setEntityFilterInput("participant", text);
  entityDebounce.schedule(text);
}

function clearEntityFilters() {
  entityDebounce.cancel();
  void gameLogStore.clearGameLogTableEntityFilters().catch(logFailure("Failed to clear game log entity filters:"));
}

function setFavoritesOnly(isActive: boolean) {
  gameLogTable.value.vip = isActive;
  lookupGameLog();
}

function handleGameLogFilterChange(value: unknown) {
  gameLogTable.value.filter = Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  lookupGameLog();
}

const getGameLogRowId = createTableRowIds();

const { table, pageSizes, totalItems, handlePageSizeChange } = usePagedDataTable(
  {
    persistKey: "gameLog",
    get data() {
      return gameLogTableData.value;
    },
    columns,
    getRowId: getGameLogRowId,
    initialSorting: [],
    tableOptions: {
      autoResetPageIndex: false,
    },
  },
  { isClampedToMaxTableSize: true }
);

const route = useRoute();

function handleViewModeChange(mode: SessionsViewMode) {
  void setSessionsViewMode(mode).catch(logFailure("Failed to change sessions view mode:"));
}

watch(
  () => (route.name === "game-log" ? route.query : undefined),
  (query) => {
    if (query?.["view"] === "sightings") {
      handleViewModeChange("sightings");
    }
  },
  { immediate: true }
);
</script>
