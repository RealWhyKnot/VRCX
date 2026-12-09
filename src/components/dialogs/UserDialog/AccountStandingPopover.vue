<template>
  <Popover v-if="accountStanding" @update:open="handleOpen">
    <PopoverTrigger as-child>
      <button
        type="button"
        class="inline-flex h-5 cursor-pointer rounded-md outline-none hover:brightness-125 focus-visible:ring-[3px] focus-visible:ring-ring/50"
        :title="t('dialog.user.tags.account_standing')"
      >
        <Badge variant="outline" class="h-5 px-1.5 text-xs leading-none capitalize" :class="standingClass">
          <ShieldCheck v-if="isGood" class="h-2.5 w-2.5" />
          <ShieldAlert v-else class="h-2.5 w-2.5" />
          {{ accountStanding }}
        </Badge>
      </button>
    </PopoverTrigger>
    <PopoverContent side="bottom" align="start" class="w-75">
      <div class="flex items-center gap-2">
        <span class="text-sm font-medium">{{ t("dialog.user.tags.account_standing") }}</span>
        <Button
          size="icon-sm"
          variant="ghost"
          class="ml-auto rounded-full"
          :aria-label="t('common.actions.refresh')"
          :title="t('common.actions.refresh')"
          :disabled="loading"
          @click="reload"
        >
          <RefreshCw class="size-4" :class="{ 'animate-spin': loading }" />
        </Button>
      </div>
      <dl
        v-if="loaded && (sanctions.length > 0 || issueClearDays > 0)"
        class="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-xs"
        data-testid="account-standing-stats"
      >
        <dt class="text-muted-foreground">{{ t("dialog.user.tags.account_standing_active_sanctions") }}</dt>
        <dd class="text-right tabular-nums">{{ sanctions.length }}</dd>
        <template v-if="issueClearDays > 0">
          <dt class="text-muted-foreground">{{ t("dialog.user.tags.account_standing_days_to_clear") }}</dt>
          <dd class="text-right tabular-nums">{{ issueClearDays }}</dd>
        </template>
      </dl>
      <div class="mt-2.5 border-t border-border pt-2.5 text-xs" data-testid="account-standing-sanctions">
        <div v-if="error" class="flex items-center justify-between gap-2 text-muted-foreground">
          <span>{{ t("dialog.user.tags.account_standing_load_failed") }}</span>
          <Button size="sm" variant="outline" class="h-6 px-2 text-xs" @click="reload">
            {{ t("common.actions.retry") }}
          </Button>
        </div>
        <div v-else-if="!loaded" class="text-muted-foreground">{{ t("dialog.user.tags.account_standing_loading") }}</div>
        <div v-else-if="sanctions.length === 0" class="text-muted-foreground">
          {{ t("dialog.user.tags.account_standing_no_sanctions") }}
        </div>
        <ul v-else class="flex max-h-60 flex-col divide-y divide-border overflow-y-auto">
          <li v-for="sanction in sanctions" :key="sanction.key" class="flex flex-col gap-0.5 py-2 first:pt-0 last:pb-0">
            <div class="flex items-center gap-2">
              <span class="min-w-0 flex-1 truncate font-medium capitalize" :title="sanction.type">{{
                sanction.type || t("dialog.user.tags.account_standing_sanction")
              }}</span>
              <span v-if="sanction.status" class="shrink-0 capitalize text-muted-foreground">{{ sanction.status }}</span>
            </div>
            <span v-if="sanction.reason" class="wrap-anywhere text-muted-foreground">{{ sanction.reason }}</span>
            <span v-if="sanction.createdAt" class="x-grey font-mono">
              {{ t("dialog.user.tags.account_standing_issued") }}: {{ formatDateFilter(sanction.createdAt, "long") }}
            </span>
            <span v-if="sanction.expiresAt" class="x-grey font-mono">
              {{ t("dialog.user.tags.account_standing_expires") }}: {{ formatDateFilter(sanction.expiresAt, "long") }}
            </span>
          </li>
        </ul>
      </div>
    </PopoverContent>
  </Popover>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { RefreshCw, ShieldAlert, ShieldCheck } from "lucide-vue-next";
import { useI18n } from "vue-i18n";

import { formatDateFilter } from "../../../coordinators/date-coordinator";
import Badge from "../../ui/badge/Badge.vue";
import Button from "../../ui/button/Button.vue";
import Popover from "../../ui/popover/Popover.vue";
import PopoverContent from "../../ui/popover/PopoverContent.vue";
import PopoverTrigger from "../../ui/popover/PopoverTrigger.vue";
import { useAccountStanding } from "./composables/use-account-standing";

const props = defineProps<{
  active: boolean;
  fallbackStanding: string | undefined;
}>();

const { t } = useI18n();

const {
  standing: accountStanding,
  issueClearDays,
  sanctions,
  loading,
  loaded,
  error,
  refresh,
} = useAccountStanding(
  () => props.active,
  () => props.fallbackStanding
);

const isGood = computed(() => accountStanding.value === "good");
const standingClass = computed(() => (isGood.value ? "text-green-500 border-green-500!" : "text-red-500 border-red-500!"));

function reload() {
  refresh().catch((err: unknown) => {
    console.error(err);
  });
}

function handleOpen(isOpen: boolean) {
  if (isOpen && !loaded.value && !loading.value) {
    reload();
  }
}
</script>
