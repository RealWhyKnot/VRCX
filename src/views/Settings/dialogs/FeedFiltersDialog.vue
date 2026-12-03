<template>
  <Dialog :open="!!feedFiltersDialogMode" @update:open="(open) => !open && handleDialogClose()">
    <DialogContent class="sm:max-w-140 flex flex-col overflow-hidden">
      <DialogHeader>
        <DialogTitle>{{ dialogTitle }}</DialogTitle>
      </DialogHeader>
      <div class="text-[15px] min-h-0 flex-1 overflow-y-auto">
        <div v-for="setting in currentOptions" :key="setting.key" class="mb-[5px] flex items-center">
          <span class="inline-block min-w-[190px] pr-2.5 text-right"
            >{{ setting.name
            }}<TooltipWrapper v-if="setting.tooltip" class="ml-1.5" side="top" :content="setting.tooltip">
              <AlertTriangle v-if="setting.tooltipWarning" class="inline-block" />
              <Info v-else class="inline-block" />
            </TooltipWrapper>
          </span>

          <ToggleGroup
            type="single"
            required
            variant="outline"
            size="sm"
            :model-value="currentSharedFeedFilters[setting.key]"
            @update:model-value="(value) => handleSharedFeedFilterChange(setting.key, value)"
          >
            <ToggleGroupItem v-for="option in setting.options" :key="option.label" :value="option.label">
              {{ t(option.textKey) }}
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <template v-if="photonLoggingEnabled">
          <br />
          <div class="mb-[5px] flex items-center">
            <span class="inline-block min-w-[190px] pr-2.5 text-right">{{ t("view.feed.photon_event_logging") }}</span>
          </div>
          <div v-for="setting in photonFeedFiltersOptions" :key="setting.key" class="mb-[5px] flex items-center">
            <span class="inline-block min-w-[190px] pr-2.5 text-right">{{ setting.name }}</span>
            <ToggleGroup
              type="single"
              required
              variant="outline"
              size="sm"
              :model-value="currentSharedFeedFilters[setting.key]"
              @update:model-value="(value) => handleSharedFeedFilterChange(setting.key, value)"
            >
              <ToggleGroupItem v-for="option in setting.options" :key="option.label" :value="option.label">
                {{ t(option.textKey) }}
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        </template>
      </div>

      <DialogFooter>
        <Button variant="secondary" @click="resetFeedFilters">{{ t("dialog.shared_feed_filters.reset") }}</Button>
        <Button @click="handleDialogClose">{{ t("dialog.shared_feed_filters.close") }}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import Dialog from "@/components/ui/dialog/Dialog.vue";
import DialogContent from "@/components/ui/dialog/DialogContent.vue";
import DialogFooter from "@/components/ui/dialog/DialogFooter.vue";
import DialogHeader from "@/components/ui/dialog/DialogHeader.vue";
import DialogTitle from "@/components/ui/dialog/DialogTitle.vue";
import { AlertTriangle, Info } from "lucide-vue-next";
import Button from "@/components/ui/button/Button.vue";
import { computed } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";

import { useNotificationsSettingsStore } from "../../../stores/settings/notifications";
import { usePhotonStore } from "../../../stores/photon";
import { useSharedFeedStore } from "../../../stores/shared-feed";
import ToggleGroup from "../../../components/ui/toggle-group/ToggleGroup.vue";
import ToggleGroupItem from "../../../components/ui/toggle-group/ToggleGroupItem.vue";
import { feedFiltersOptions, sharedFeedFiltersDefaults } from "../../../shared/constants/feed-filters";

import { configRepository } from "../../../services/config";
import { logError } from "../../../stores/notification/errors";

const { t } = useI18n();

const { photonLoggingEnabled } = storeToRefs(usePhotonStore());
const { notyFeedFiltersOptions, wristFeedFiltersOptions, photonFeedFiltersOptions } = feedFiltersOptions();
const { sharedFeedFilters } = storeToRefs(useNotificationsSettingsStore());
const { loadSharedFeed } = useSharedFeedStore();

const props = withDefaults(defineProps<{ feedFiltersDialogMode?: string }>(), { feedFiltersDialogMode: "" });

const modes = {
  noty: { options: notyFeedFiltersOptions, titleKey: "dialog.shared_feed_filters.notification" },
  wrist: { options: wristFeedFiltersOptions, titleKey: "dialog.shared_feed_filters.wrist" },
  alarm: { options: notyFeedFiltersOptions, titleKey: "dialog.shared_feed_filters.alarm" },
} as const satisfies Record<"noty" | "wrist" | "alarm", { options: typeof notyFeedFiltersOptions; titleKey: string }>;

type FeedFiltersMode = keyof typeof modes;

function isFeedFiltersMode(value: string): value is FeedFiltersMode {
  return value in modes;
}

const mode = computed<FeedFiltersMode>(() => (isFeedFiltersMode(props.feedFiltersDialogMode) ? props.feedFiltersDialogMode : "wrist"));

const currentOptions = computed(() => modes[mode.value].options);

const currentSharedFeedFilters = computed<Record<string, string | undefined>>(
  () => sharedFeedFilters.value[mode.value] ?? sharedFeedFiltersDefaults[mode.value]
);

const dialogTitle = computed(() => t(modes[mode.value].titleKey));

const emit = defineEmits<{ "update:feedFiltersDialogMode": [value: string] }>();

function saveSharedFeedFilters() {
  void configRepository.setString("sharedFeedFilters", JSON.stringify(sharedFeedFilters.value)).catch(logError);
  if (props.feedFiltersDialogMode === "wrist") {
    void loadSharedFeed().catch(logError);
  }
}

function resetFeedFilters() {
  sharedFeedFilters.value[mode.value] = {
    ...sharedFeedFiltersDefaults[mode.value],
  };
  saveSharedFeedFilters();
}

function handleSharedFeedFilterChange(key: string, value: unknown) {
  if (typeof value === "string") {
    const filters = (sharedFeedFilters.value[mode.value] ??= { ...sharedFeedFiltersDefaults[mode.value] });
    filters[key] = value;
  }
  saveSharedFeedFilters();
}

function handleDialogClose() {
  emit("update:feedFiltersDialogMode", "");
}
</script>
