<template>
  <div ref="gameLogRef" class="x-container x-container-auto-height">
    <template v-if="sessionsViewMode === 'sessions'">
      <GameLogSessions>
        <template #leading>
          <ToggleGroup type="single" variant="outline" size="sm" :model-value="sessionsViewMode" class="shrink-0" @update:model-value="handleViewModeChange">
            <TooltipWrapper side="bottom" :content="t('view.game_log.sessions.switch_to_sessions')">
              <ToggleGroupItem
                value="sessions"
                class="px-2"
                :class="sessionsViewMode === 'sessions' && 'bg-accent text-accent-foreground'"
                :aria-label="t('view.game_log.sessions.switch_to_sessions')"
              >
                <Logs class="size-4" />
              </ToggleGroupItem>
            </TooltipWrapper>
            <TooltipWrapper side="bottom" :content="t('view.game_log.sessions.switch_to_table')">
              <ToggleGroupItem value="table" class="px-2" :aria-label="t('view.game_log.sessions.switch_to_table')">
                <Table2 class="size-4" />
              </ToggleGroupItem>
            </TooltipWrapper>
          </ToggleGroup>
        </template>
      </GameLogSessions>
    </template>

    <template v-else>
      <DataTableLayout
        :table="table"
        :loading="gameLogTable.loading"
        auto-height
        :page-sizes="pageSizes"
        :total-items="totalItems"
        :on-page-size-change="handlePageSizeChange"
      >
        <template #toolbar>
          <LogTableToolbar v-model:search="gameLogTable.search" :search-placeholder="t('view.game_log.search_placeholder')" @commit-search="lookupGameLog">
            <template #leading>
              <ToggleGroup type="single" variant="outline" size="sm" :model-value="sessionsViewMode" @update:model-value="handleViewModeChange">
                <TooltipWrapper side="bottom" :content="t('view.game_log.sessions.switch_to_sessions')">
                  <ToggleGroupItem value="sessions" class="px-2" :aria-label="t('view.game_log.sessions.switch_to_sessions')">
                    <Logs class="size-4" />
                  </ToggleGroupItem>
                </TooltipWrapper>
                <TooltipWrapper side="bottom" :content="t('view.game_log.sessions.switch_to_table')">
                  <ToggleGroupItem
                    value="table"
                    class="px-2"
                    :class="sessionsViewMode === 'table' && 'bg-accent text-accent-foreground'"
                    :aria-label="t('view.game_log.sessions.switch_to_table')"
                  >
                    <Table2 class="size-4" />
                  </ToggleGroupItem>
                </TooltipWrapper>
              </ToggleGroup>
              <FavoritesOnlyToggle :is-active="gameLogTable.vip" @update="setFavoritesOnly" />
            </template>
            <template #filters>
              <Select multiple :model-value="Array.isArray(gameLogTable.filter) ? gameLogTable.filter : []" @update:model-value="handleGameLogFilterChange">
                <SelectTrigger class="min-w-[120px] flex-1">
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
                :model-value="gameLogTable.creator"
                :maxlength="100"
                :placeholder="t('view.game_log.creator_placeholder')"
                class="w-[150px] min-w-0 shrink-0"
                clearable
                data-testid="gamelog-filter-creator"
                @update:model-value="handleCreatorInput"
                @keyup.enter="entityDebounce.commitNow"
              />
              <InputGroupField
                :model-value="gameLogTable.participant"
                :maxlength="100"
                :placeholder="t('view.game_log.participant_placeholder')"
                class="w-[150px] min-w-0 shrink-0"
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
          </LogTableToolbar>
        </template>
      </DataTableLayout>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Button from "@/components/ui/button/Button.vue";
import InputGroupField from "@/components/ui/input-group/InputGroupField.vue";
import Select from "@/components/ui/select/Select.vue";
import SelectContent from "@/components/ui/select/SelectContent.vue";
import SelectGroup from "@/components/ui/select/SelectGroup.vue";
import SelectItem from "@/components/ui/select/SelectItem.vue";
import SelectTrigger from "@/components/ui/select/SelectTrigger.vue";
import SelectValue from "@/components/ui/select/SelectValue.vue";
import { Logs, Table2, X } from "lucide-vue-next";
import ToggleGroup from "@/components/ui/toggle-group/ToggleGroup.vue";
import ToggleGroupItem from "@/components/ui/toggle-group/ToggleGroupItem.vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";

import { useGameLogStore } from "../../stores/gameLog";
import { useModalStore } from "../../stores/modal";
import { logFailure } from "../../stores/log-failure";
import type { GameLogEntry } from "../../stores/gameLog/types";
import DataTableLayout from "../../components/ui/data-table/DataTableLayout.vue";
import FavoritesOnlyToggle from "../../components/ui/data-table/FavoritesOnlyToggle.vue";
import LogTableToolbar from "../../components/ui/data-table/LogTableToolbar.vue";
import TooltipWrapper from "../../components/ui/tooltip/TooltipWrapper.vue";
import { createColumns } from "./columns.tsx";
import { database } from "../../services/database";
import { usePagedDataTable } from "../../composables/use-paged-data-table";
import { createTableRowIds } from "../../shared/utils/row-keys";
import { useEntityFilterInputs } from "./composables/use-entity-filter-inputs";
import GameLogSessions from "./components/GameLogSessions.vue";

const gameLogStore = useGameLogStore();
const { gameLogTableLookup, setSessionsViewMode } = gameLogStore;
const { gameLogTable, gameLogTableData, sessionsViewMode } = storeToRefs(gameLogStore);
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
  gameLogTable.value.creator = text;
  entityDebounce.schedule(text);
}

function handleParticipantInput(value: unknown) {
  const text = typeof value === "string" ? value : "";
  gameLogTable.value.participant = text;
  entityDebounce.schedule(text);
}

function clearEntityFilters() {
  entityDebounce.cancel();
  gameLogTable.value.creator = "";
  gameLogTable.value.participant = "";
  if (typeof gameLogStore.clearGameLogTableEntityFilters === "function") {
    void gameLogStore.clearGameLogTableEntityFilters().catch(logFailure("Failed to clear game log entity filters:"));
    return;
  }
  lookupGameLog();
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

function handleViewModeChange(mode: unknown) {
  if (mode === "sessions" || mode === "table") {
    void setSessionsViewMode(mode).catch(logFailure("Failed to change sessions view mode:"));
  }
}
</script>
