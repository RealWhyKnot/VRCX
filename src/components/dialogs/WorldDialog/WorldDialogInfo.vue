<template>
  <div class="flex flex-col gap-2.5 mt-2.5">
    <div class="rounded-xl bg-(--profile-card) p-3">
      <div class="text-[10px] font-bold uppercase tracking-wide text-muted-foreground mb-2 pb-2 border-b border-border">
        {{ t("dialog.user.info.vrcx_info") }}
      </div>
      <div class="flex flex-col gap-1.5">
        <TooltipWrapper side="right" :content="formatDateFilter(worldDialog.lastVisit, 'long')" :disabled="!worldDialog.lastVisit">
          <div class="flex items-start justify-between gap-2 text-xs">
            <span class="text-muted-foreground shrink-0">{{ t("dialog.world.info.last_visited") }}</span>
            <span class="truncate text-right text-muted-foreground">
              {{ timeAgo(worldDialog.lastVisit) }}
            </span>
          </div>
        </TooltipWrapper>
        <TooltipWrapper side="right" :content="t('dialog.user.info.open_previous_instance')">
          <div class="flex items-start justify-between gap-2 text-xs cursor-pointer" @click="showPreviousInstancesListDialog(worldDialog.ref)">
            <span class="inline-flex items-center gap-1 text-muted-foreground shrink-0">
              {{ t("dialog.world.info.visit_count") }}
            </span>
            <span class="text-right text-muted-foreground">
              {{ worldDialog.visitCount === 0 ? "\u2014" : worldDialog.visitCount }}
            </span>
          </div>
        </TooltipWrapper>
        <TooltipWrapper side="right" :content="timeToText(worldDialog.timeSpent, true)" :disabled="!worldDialog.lastVisit">
          <div class="flex items-start justify-between gap-2 text-xs">
            <span class="text-muted-foreground shrink-0">{{ t("dialog.world.info.time_spent") }}</span>
            <span class="text-right text-muted-foreground">
              {{ timeAgo(Date.now() - worldDialog.timeSpent) }}
            </span>
          </div>
        </TooltipWrapper>
        <div v-if="worldDialog.crowd.count > 0" class="flex items-start justify-between gap-2 text-xs" data-testid="world-crowd">
          <span class="text-muted-foreground shrink-0">{{ t("dialog.world.info.crowd") }}</span>
          <span class="text-right text-muted-foreground tabular-nums">
            {{ t("dialog.world.info.crowd_value", { typical: worldDialog.crowd.typicalUsers, peak: worldDialog.crowd.peakUsers }) }}
          </span>
        </div>
      </div>
    </div>

    <div class="rounded-xl bg-(--profile-card) p-3">
      <div class="text-[10px] font-bold uppercase tracking-wide text-muted-foreground mb-2 pb-2 border-b border-border">
        {{ t("dialog.world.info.header") }}
      </div>
      <div class="flex flex-col gap-1.5">
        <div
          v-if="worldDialog.ref.previewYoutubeId"
          class="flex items-start justify-between gap-2 text-xs cursor-pointer"
          @click="openExternalLink(`https://www.youtube.com/watch?v=${worldDialog.ref.previewYoutubeId}`)"
        >
          <span class="text-muted-foreground shrink-0">{{ t("dialog.world.info.youtube_preview") }}</span>
          <span class="truncate text-right text-muted-foreground">
            {{ worldDialog.ref.previewYoutubeId }}
          </span>
        </div>
        <TooltipWrapper side="right" :content="formatDateFilter(worldDialog.ref.created_at, 'long')" :disabled="!worldDialog.ref.created_at">
          <div class="flex items-start justify-between gap-2 text-xs">
            <span class="text-muted-foreground shrink-0">{{ t("dialog.world.info.created") }}</span>
            <span class="truncate text-right text-muted-foreground">
              {{ timeAgo(worldDialog.ref.created_at) }}
            </span>
          </div>
        </TooltipWrapper>
        <div class="flex items-start justify-between gap-2 text-xs">
          <span class="inline-flex items-center text-muted-foreground shrink-0">
            {{ t("dialog.world.info.last_updated") }}
            <TooltipWrapper v-if="Object.keys(worldDialog.fileAnalysis).length" side="right">
              <template #content>
                <template v-for="(created_at, platform) in worldDialogPlatformCreatedAt" :key="platform">
                  <div class="flex justify-between w-full">
                    <span class="mr-1">{{ platform }}:</span>
                    <span>{{ formatDateFilter(created_at, "long") }}</span>
                  </div>
                </template>
              </template>
              <ChevronDown class="size-3" />
            </TooltipWrapper>
          </span>
          <TooltipWrapper side="right" :content="formatDateFilter(worldDialog.ref.updated_at, 'long')" :disabled="!worldDialog.ref.updated_at">
            <span class="truncate text-right text-muted-foreground">
              {{ timeAgo(worldDialog.ref.updated_at) }}
            </span>
          </TooltipWrapper>
        </div>
        <TooltipWrapper
          v-if="worldDialog.ref.major_updated_at && worldDialog.ref.major_updated_at !== worldDialog.ref.updated_at"
          side="right"
          :content="formatDateFilter(worldDialog.ref.major_updated_at, 'long')"
        >
          <div class="flex items-start justify-between gap-2 text-xs">
            <span class="text-muted-foreground shrink-0">{{ t("dialog.world.info.major_updated") }}</span>
            <span class="truncate text-right text-muted-foreground">
              {{ timeAgo(worldDialog.ref.major_updated_at) }}
            </span>
          </div>
        </TooltipWrapper>
        <div class="flex items-start justify-between gap-2 text-xs">
          <span class="text-muted-foreground shrink-0">{{ t("dialog.world.info.capacity") }}</span>
          <span class="text-right text-muted-foreground">
            {{ commaNumber(worldDialog.ref.recommendedCapacity) }}
            ({{ commaNumber(worldDialog.ref.capacity) }})
          </span>
        </div>
        <TooltipWrapper side="right" :content="worldTags" :disabled="!worldTags">
          <div class="flex items-start justify-between gap-2 text-xs">
            <span class="text-muted-foreground shrink-0">{{ t("dialog.world.info.author_tags") }}</span>

            <span class="max-w-30 truncate text-right text-muted-foreground">
              {{ worldTags || "\u2014" }}
            </span>
          </div>
        </TooltipWrapper>
        <div class="flex items-start justify-between gap-2 text-xs">
          <span class="text-muted-foreground shrink-0">{{ t("dialog.world.info.visits") }}</span>
          <span class="text-right text-muted-foreground">{{ commaNumber(worldDialog.ref.visits) }}</span>
        </div>
        <div class="flex items-start justify-between gap-2 text-xs">
          <span class="text-muted-foreground shrink-0">{{ t("dialog.world.info.favorites") }}</span>
          <span class="text-right text-muted-foreground">
            {{ commaNumber(worldDialog.ref.favorites) }}
            <template v-if="(worldDialog.ref.favorites ?? 0) > 0 && (worldDialog.ref.visits ?? 0) > 0"> ({{ favoriteRate }}%) </template>
          </span>
        </div>
        <TooltipWrapper
          v-if="worldDialog.ref.labsPublicationDate !== 'none'"
          side="right"
          :content="formatDateFilter(worldDialog.ref.labsPublicationDate, 'long')"
        >
          <div class="flex items-start justify-between gap-2 text-xs">
            <span class="text-muted-foreground shrink-0">
              {{ t("dialog.world.info.labs_publication_date") }}
            </span>
            <span class="truncate text-right text-muted-foreground">
              {{ timeAgo(worldDialog.ref.labsPublicationDate) }}
            </span>
          </div>
        </TooltipWrapper>
        <div v-if="worldDialog.ref.publicationDate !== 'none'" class="flex items-start justify-between gap-2 text-xs">
          <span class="inline-flex items-center text-muted-foreground shrink-0">
            {{ t("dialog.world.info.publication_date") }}
            <TooltipWrapper v-if="isTimeInLabVisible" side="right">
              <template #content> {{ t("dialog.world.info.time_in_labs") }} {{ timeInLab }} </template>
              <ChevronDown class="size-3" />
            </TooltipWrapper>
          </span>
          <TooltipWrapper side="right" :content="formatDateFilter(worldDialog.ref.publicationDate, 'long')">
            <span class="truncate text-right text-muted-foreground">
              {{ timeAgo(worldDialog.ref.publicationDate) }}
            </span>
          </TooltipWrapper>
        </div>
        <div class="flex items-start justify-between gap-2 text-xs">
          <span class="text-muted-foreground shrink-0">{{ t("dialog.world.info.heat") }}</span>
          <span class="truncate text-right text-muted-foreground">
            {{ commaNumber(worldDialog.ref.heat) }}
          </span>
        </div>
        <div class="flex items-start justify-between gap-2 text-xs">
          <span class="text-muted-foreground shrink-0">{{ t("dialog.world.info.popularity") }}</span>
          <span class="truncate text-right text-muted-foreground">
            {{ commaNumber(worldDialog.ref.popularity) }}
          </span>
        </div>
        <div class="flex items-start justify-between gap-2 text-xs">
          <span class="text-muted-foreground shrink-0">{{ t("dialog.world.info.version") }}</span>
          <span class="text-right text-muted-foreground">
            {{ worldDialog.ref.version }}
            <template v-if="worldDialog.ref.pendingUpload"> ({{ t("dialog.world.info.pending_upload") }})</template>
          </span>
        </div>
        <TooltipWrapper
          v-if="worldDialog.feedback && (worldDialog.feedback.reportCount > 0 || worldDialog.feedback.reportScore > 0)"
          side="right"
          :content="feedbackReasonsTooltip"
          :disabled="!feedbackReasonsTooltip"
        >
          <div class="flex items-start justify-between gap-2 text-xs">
            <span class="text-muted-foreground shrink-0">{{ t("dialog.world.info.feedback_reports") }}</span>
            <span class="text-right text-muted-foreground tabular-nums">
              {{ worldDialog.feedback.reportCount }}
            </span>
          </div>
        </TooltipWrapper>
        <TooltipWrapper side="right" :content="worldDialogPlatform" :disabled="!worldDialogPlatform">
          <div class="flex items-start justify-between gap-2 text-xs">
            <span class="text-muted-foreground shrink-0">{{ t("dialog.world.info.platform") }}</span>
            <span class="block max-w-25 truncate whitespace-nowrap text-right text-muted-foreground">
              {{ worldDialogPlatform }}
            </span>
          </div>
        </TooltipWrapper>
        <div class="flex justify-between items-center gap-2 text-xs">
          <span class="text-muted-foreground">{{ t("dialog.world.info.id") }}</span>
          <Button
            class="-mr-1.5 h-5 gap-1 px-1.5 text-xs font-normal text-muted-foreground has-[>svg]:px-1.5"
            size="sm"
            variant="ghost"
            @click="copyToClipboard(worldDialog.id, t('message.world.id_copied'))"
          >
            <Copy class="size-3" />
            {{ t("dialog.world.info.copy_id") }}
          </Button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ChevronDown, Copy } from "lucide-vue-next";
import { computed } from "vue";
import Button from "@/components/ui/button/Button.vue";
import { storeToRefs } from "pinia";
import { toast } from "vue-sonner";
import { useI18n } from "vue-i18n";

import { useAuthStore } from "../../../stores/auth";
import { useInstanceStore } from "../../../stores/instance";
import { useWorldStore } from "../../../stores/world";
import { logError } from "../../../stores/vrcx-messages";
import { copyToClipboard, openExternalLink } from "../../../shared/utils/app-actions";
import { timeAgo, timeToText } from "../../../shared/utils/base/format";
import { useWorldDialogInfo } from "./use-world-dialog-info";

const { t } = useI18n();

const { worldDialog } = storeToRefs(useWorldStore());
const authStore = useAuthStore();
const { showPreviousInstancesListDialog: openPreviousInstancesListDialog } = useInstanceStore();

const { isTimeInLabVisible, timeInLab, favoriteRate, worldTags, worldDialogPlatform, worldDialogPlatformCreatedAt, commaNumber, formatDateFilter } =
  useWorldDialogInfo(worldDialog, { t, toast, sdkUnityVersion: authStore.cachedConfig.sdkUnityVersion });

const feedbackReasonsTooltip = computed(() => {
  const feedback = worldDialog.value.feedback;
  if (!feedback) {
    return "";
  }
  const reasons = feedback.reportReasons.filter((reason): reason is string => typeof reason === "string" && reason.length > 0);
  const parts: string[] = [];
  if (feedback.reportScore > 0) {
    parts.push(`${t("dialog.world.info.feedback_score")}: ${feedback.reportScore}`);
  }
  if (reasons.length > 0) {
    parts.push(reasons.join(", "));
  }
  return parts.join(" · ");
});

function showPreviousInstancesListDialog(worldRef: unknown) {
  void openPreviousInstancesListDialog("world", worldRef).catch(logError);
}
</script>
