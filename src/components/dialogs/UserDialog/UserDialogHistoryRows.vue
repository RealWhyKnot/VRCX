<template>
  <TooltipWrapper v-if="firstMet" side="right" :content="formatDateFilter(firstMet, 'long')">
    <div class="flex w-full min-w-0 items-start justify-between gap-2 overflow-hidden text-xs" data-testid="user-first-met">
      <span class="min-w-0 shrink-0 text-muted-foreground">{{ t("dialog.user.info.first_met") }}</span>
      <span class="min-w-0 truncate text-right text-muted-foreground">{{ timeAgo(firstMet) }}</span>
    </div>
  </TooltipWrapper>
  <TooltipWrapper v-if="sightings.spottedAt" side="right" :content="spottedTooltip">
    <button type="button" :class="rowButtonClass" data-testid="user-spotted" @click="openWhereSeen('sighted')">
      <span class="min-w-0 shrink-0 group-hover:text-foreground">{{ t("dialog.user.info.spotted") }}</span>
      <span class="flex min-w-0 flex-1 items-baseline justify-end gap-1 overflow-hidden text-right">
        <span v-if="sightings.spottedWorldName" class="min-w-0 truncate group-hover:text-foreground" data-testid="user-spotted-world">
          {{ sightings.spottedWorldName }}
        </span>
        <span
          class="max-w-full min-w-0 shrink-0 truncate tabular-nums"
          :class="sightings.spottedWorldName ? 'text-muted-foreground' : 'group-hover:text-foreground'"
        >
          {{ sightings.spottedWorldName ? `· ${timeAgo(sightings.spottedAt)}` : timeAgo(sightings.spottedAt) }}
        </span>
      </span>
    </button>
  </TooltipWrapper>
  <TooltipWrapper v-if="sightings.hostedCount > 0" side="right" :content="formatDateFilter(sightings.lastHostedAt, 'long')">
    <button type="button" :class="rowButtonClass" data-testid="user-hosted" @click="openWhereSeen('hosted')">
      <span class="min-w-0 shrink-0 group-hover:text-foreground">{{ t("dialog.user.info.hosted") }}</span>
      <span class="min-w-0 truncate text-right tabular-nums group-hover:text-foreground">{{ sightings.hostedCount.toLocaleString() }}</span>
    </button>
  </TooltipWrapper>
  <TooltipWrapper v-if="latest" side="right">
    <template #content>
      <template v-for="change in shown" :key="change.created_at">
        <span>{{ change.from }} → {{ change.to }}: {{ formatDateFilter(change.created_at, "long") }}</span
        ><br />
      </template>
    </template>
    <div class="flex w-full min-w-0 items-start justify-between gap-2 overflow-hidden text-xs" data-testid="user-rank-changed">
      <span class="min-w-0 shrink-0 text-muted-foreground">{{ t("dialog.user.info.rank_changed") }}</span>
      <span class="min-w-0 truncate text-right text-muted-foreground">{{ timeAgo(latest.created_at) }}</span>
    </div>
  </TooltipWrapper>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import TooltipWrapper from "@/components/ui/tooltip/TooltipWrapper.vue";
import { formatDateFilter } from "@/coordinators/date-coordinator";
import type { SightingSummary } from "@/services/database/sightings";
import { timeAgo } from "@/shared/utils/base/format";
import type { UserDialogTrustChange } from "@/stores/user-state";
import { openWhereSeen } from "./composables/use-where-seen";

const MAX_CHANGES_SHOWN = 8;

const rowButtonClass =
  "group flex w-full min-w-0 cursor-pointer items-start justify-between gap-2 overflow-hidden rounded-sm text-left text-xs text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

defineOptions({ name: "UserDialogHistoryRows" });

const props = defineProps<{ firstMet: string; sightings: SightingSummary; trustHistory: UserDialogTrustChange[] }>();

const { t } = useI18n();

const shown = computed(() => props.trustHistory.slice(0, MAX_CHANGES_SHOWN));
const latest = computed(() => shown.value[0]);
const spottedTooltip = computed(() => {
  const formatted = formatDateFilter(props.sightings.spottedAt, "long");
  return props.sightings.spottedWorldName ? `${props.sightings.spottedWorldName} · ${formatted}` : formatted;
});
</script>
