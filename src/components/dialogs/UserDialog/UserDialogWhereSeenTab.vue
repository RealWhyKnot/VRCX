<template>
  <div class="@container flex h-full min-h-0 flex-col gap-2 overflow-hidden rounded-xl bg-(--profile-card) p-2" data-testid="where-seen">
    <div class="flex min-w-0 shrink-0 items-center gap-2">
      <Button
        class="shrink-0 rounded-full"
        variant="ghost"
        size="icon-sm"
        :aria-label="t('dialog.user.where_seen.refresh')"
        :disabled="isLoading"
        data-testid="where-seen-refresh"
        @click="reload"
      >
        <Spinner v-if="isLoading" />
        <RefreshCw v-else />
      </Button>
      <ToggleGroup
        class="min-w-0 flex-wrap"
        type="single"
        variant="outline"
        size="sm"
        :model-value="filter.kind || ALL"
        data-testid="where-seen-kinds"
        @update:model-value="selectKind"
      >
        <ToggleGroupItem :value="ALL" data-testid="where-seen-kind-all">{{ t("dialog.user.where_seen.all") }} {{ entries.length }}</ToggleGroupItem>
        <ToggleGroupItem v-for="kind in WHERE_SEEN_KINDS" :key="kind" :value="kind" :data-testid="`where-seen-kind-${kind}`">
          {{ t(`dialog.user.where_seen.${kind}`) }} {{ counts.get(kind) ?? 0 }}
        </ToggleGroupItem>
      </ToggleGroup>
      <TooltipWrapper side="bottom" :content="t('dialog.user.where_seen.open_instance_log')">
        <Button
          class="ml-auto shrink-0 rounded-full"
          variant="ghost"
          size="icon-sm"
          :aria-label="t('dialog.user.where_seen.open_instance_log')"
          data-testid="where-seen-instance-log"
          @click="openInstanceLog({ participant: userId })"
        >
          <History />
        </Button>
      </TooltipWrapper>
    </div>
    <div class="flex min-w-0 shrink-0 flex-wrap items-center gap-2">
      <InputGroupField
        v-model="filter.creator"
        :maxlength="MAX_FILTER_LENGTH"
        :placeholder="t('dialog.user.where_seen.creator_placeholder')"
        size="sm"
        clearable
        class="w-40 min-w-0"
        data-testid="where-seen-creator"
      />
      <InputGroupField
        v-model="filter.text"
        :maxlength="MAX_FILTER_LENGTH"
        :placeholder="t('dialog.user.where_seen.search_placeholder')"
        size="sm"
        clearable
        class="w-48 min-w-0"
        data-testid="where-seen-text"
      />
    </div>
    <div v-if="hosts.length || seenWith.length" class="flex shrink-0 flex-col gap-1.5 text-xs" data-testid="where-seen-insights">
      <div v-if="hosts.length" class="flex min-w-0 flex-wrap items-center gap-1">
        <span class="mr-1 shrink-0 text-muted-foreground">{{ t("dialog.user.where_seen.hosts") }}</span>
        <button
          v-for="host in hosts"
          :key="host.creatorId"
          type="button"
          :class="chipClass(filter.creator === host.creatorId)"
          :aria-pressed="filter.creator === host.creatorId"
          data-testid="where-seen-host"
          @click="toggleCreator(host.creatorId)"
        >
          <span class="max-w-32 truncate">{{ host.creatorName || host.creatorId }}</span>
          <span class="text-muted-foreground tabular-nums">{{ host.places }}</span>
        </button>
      </div>
      <div v-if="seenWith.length" class="flex min-w-0 flex-wrap items-center gap-1">
        <span class="mr-1 shrink-0 text-muted-foreground">{{ t("dialog.user.where_seen.seen_with") }}</span>
        <button
          v-for="person in seenWith"
          :key="person.userId"
          type="button"
          :class="chipClass(false)"
          data-testid="where-seen-person"
          @click="showUserDialog(person.userId)"
        >
          <span class="max-w-32 truncate">{{ person.displayName || person.userId }}</span>
          <span class="text-muted-foreground tabular-nums">{{ person.places }}</span>
        </button>
      </div>
    </div>
    <div class="min-h-0 flex-1 overflow-auto">
      <ul v-if="visible.length" class="flex flex-col" data-testid="where-seen-list">
        <li
          v-for="entry in visible"
          :key="`${entry.kind}:${entry.location}`"
          class="flex min-w-0 items-center gap-2 rounded-md px-1.5 py-1 hover:bg-accent/50"
          data-testid="where-seen-row"
        >
          <div class="flex min-w-0 flex-1 flex-col">
            <button type="button" :class="linkClass" class="text-sm font-medium" data-testid="where-seen-world" @click="showWorldDialog(entry.location)">
              {{ entry.worldName || entry.worldId }}
            </button>
            <div class="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
              <span class="shrink-0">{{ t(`dialog.user.where_seen.${entry.kind}`) }}</span>
              <button v-if="entry.creatorId" type="button" :class="linkClass" data-testid="where-seen-creator-link" @click="openCreator(entry.creatorId)">
                {{ entry.creatorName || entry.creatorId }}
              </button>
              <span v-if="entry.times > 1" class="shrink-0 tabular-nums">{{ t("dialog.user.where_seen.times", { count: entry.times }) }}</span>
              <span v-if="entry.mutuals > 0" class="shrink-0 tabular-nums">{{ t("dialog.user.where_seen.mutuals", { count: entry.mutuals }) }}</span>
            </div>
          </div>
          <TooltipWrapper side="left" :content="formatDateFilter(entry.lastAt, 'long')">
            <span class="shrink-0 text-xs text-muted-foreground">{{ timeAgo(entry.lastAt) }}</span>
          </TooltipWrapper>
          <TooltipWrapper v-if="hasInstance(entry.location)" side="left" :content="t('dialog.user.where_seen.instance_info')">
            <Button
              variant="ghost"
              size="icon-sm"
              class="shrink-0 rounded-full"
              :aria-label="t('dialog.user.where_seen.instance_info')"
              data-testid="where-seen-instance-info"
              @click="instanceStore.showPreviousInstancesInfoDialog(entry.location)"
            >
              <Info />
            </Button>
          </TooltipWrapper>
          <TooltipWrapper v-if="isLogged(entry)" side="left" :content="t('dialog.user.where_seen.open_instance_log')">
            <Button
              variant="ghost"
              size="icon-sm"
              class="shrink-0 rounded-full"
              :aria-label="t('dialog.user.where_seen.open_instance_log')"
              data-testid="where-seen-row-log"
              @click="openRowLog(entry)"
            >
              <History />
            </Button>
          </TooltipWrapper>
        </li>
      </ul>
      <div v-else-if="!isLoading" class="py-6 text-center text-sm text-muted-foreground" data-testid="where-seen-empty">
        {{ t("dialog.user.where_seen.empty") }}
      </div>
      <div v-if="hiddenCount > 0" class="flex justify-center py-2">
        <Button variant="ghost" size="sm" data-testid="where-seen-more" @click="showMore">
          {{ t("dialog.user.where_seen.show_more", { count: hiddenCount }) }}
        </Button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { History, Info, RefreshCw } from "lucide-vue-next";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import Button from "@/components/ui/button/Button.vue";
import InputGroupField from "@/components/ui/input-group/InputGroupField.vue";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import ToggleGroup from "@/components/ui/toggle-group/ToggleGroup.vue";
import ToggleGroupItem from "@/components/ui/toggle-group/ToggleGroupItem.vue";
import TooltipWrapper from "@/components/ui/tooltip/TooltipWrapper.vue";
import { formatDateFilter } from "@/coordinators/date-coordinator";
import { showGroupDialog } from "@/coordinators/group-dialog-coordinator";
import { openInstanceLog } from "@/coordinators/instance-log-coordinator";
import { showUserDialog } from "@/coordinators/user-coordinator";
import { showWorldDialog } from "@/coordinators/world-coordinator";
import { timeAgo } from "@/shared/utils/base/format";
import { MAX_FILTER_LENGTH } from "@/shared/utils/instance-sightings";
import { WHERE_SEEN_KINDS, asWhereSeenKind, type WhereSeenEntry } from "@/shared/utils/where-seen";
import { useInstanceStore } from "@/stores/instance";
import { logError } from "@/stores/notification/errors";
import { useUserStore } from "@/stores/user";
import { useWhereSeen } from "./composables/use-where-seen";

defineOptions({ name: "UserDialogWhereSeenTab" });

const ALL = "all";
const PAGE_SIZE = 100;

const props = defineProps<{ userId: string; isActive: boolean }>();

const { t } = useI18n();
const instanceStore = useInstanceStore();
const userStore = useUserStore();

const { entries, seenWith, isLoading, filter, shown, counts, hosts, load, toggleCreator } = useWhereSeen(
  { userId: () => props.userId, selfId: () => userStore.currentUser.id, isActive: () => props.isActive },
  logError
);

const limit = ref(PAGE_SIZE);
const visible = computed(() => shown.value.slice(0, limit.value));
const hiddenCount = computed(() => Math.max(0, shown.value.length - limit.value));

const linkClass =
  "min-w-0 cursor-pointer truncate rounded-sm text-left outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring";

watch(
  filter,
  () => {
    limit.value = PAGE_SIZE;
  },
  { deep: true }
);

function chipClass(isSelected: boolean): string {
  return [
    "inline-flex min-w-0 cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
    isSelected ? "border-primary bg-accent" : "border-border",
  ].join(" ");
}

function reload() {
  void load().catch(logError);
}

function selectKind(value: unknown) {
  filter.value.kind = asWhereSeenKind(value) ?? "";
}

function showMore() {
  limit.value += PAGE_SIZE;
}

function hasInstance(location: string): boolean {
  return location.includes(":");
}

function isLogged(entry: WhereSeenEntry): boolean {
  return entry.kind === "sighted" || entry.kind === "hosted";
}

function openCreator(creatorId: string) {
  if (creatorId.startsWith("grp_")) {
    showGroupDialog(creatorId);
  } else {
    showUserDialog(creatorId);
  }
}

function openRowLog(entry: WhereSeenEntry) {
  if (entry.kind === "hosted") {
    openInstanceLog({ creator: props.userId });
  } else {
    openInstanceLog({ participant: props.userId, query: entry.worldId });
  }
}
</script>
