<template>
  <ToggleGroup type="single" variant="outline" size="sm" :model-value="mode" class="shrink-0" data-testid="gamelog-view-toggle" @update:model-value="select">
    <TooltipWrapper v-for="view in views" :key="view.mode" side="bottom" :content="t(view.labelKey)">
      <ToggleGroupItem
        :value="view.mode"
        class="px-2"
        :class="mode === view.mode && 'bg-accent text-accent-foreground'"
        :aria-label="t(view.labelKey)"
        :data-testid="`gamelog-view-${view.mode}`"
      >
        <component :is="view.icon" class="size-4" />
      </ToggleGroupItem>
    </TooltipWrapper>
  </ToggleGroup>
</template>

<script setup lang="ts">
import { Binoculars, Logs, Table2 } from "lucide-vue-next";
import { useI18n } from "vue-i18n";

import ToggleGroup from "@/components/ui/toggle-group/ToggleGroup.vue";
import ToggleGroupItem from "@/components/ui/toggle-group/ToggleGroupItem.vue";
import TooltipWrapper from "@/components/ui/tooltip/TooltipWrapper.vue";
import { isSessionsViewMode, type SessionsViewMode } from "@/stores/gameLog/types";

defineProps<{ mode: SessionsViewMode }>();
const emit = defineEmits<{ change: [mode: SessionsViewMode] }>();

const { t } = useI18n();

const views = [
  { mode: "sessions", icon: Logs, labelKey: "view.game_log.sessions.switch_to_sessions" },
  { mode: "table", icon: Table2, labelKey: "view.game_log.sessions.switch_to_table" },
  { mode: "sightings", icon: Binoculars, labelKey: "view.game_log.sessions.switch_to_sightings" },
] as const;

function select(value: unknown) {
  if (isSessionsViewMode(value)) {
    emit("change", value);
  }
}
</script>
