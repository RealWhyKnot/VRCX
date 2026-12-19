<template>
  <Dialog :open="visible" @update:open="(open) => !open && emit('close')">
    <DialogContent class="sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>{{ t("dialog.group_moderation.header") }}</DialogTitle>
      </DialogHeader>

      <div class="flex items-center gap-2">
        <InputGroupSearch v-model="search" size="sm" class="flex-1" :placeholder="t('dialog.group_moderation.search_placeholder')" />
        <TooltipWrapper side="top" :content="t('common.actions.refresh')">
          <Button
            size="icon-sm"
            variant="ghost"
            class="shrink-0 rounded-full"
            :aria-label="t('common.actions.refresh')"
            :disabled="isLoading"
            @click="loadCounts"
          >
            <RefreshCw class="size-4" :class="{ 'animate-spin': isLoading }" />
          </Button>
        </TooltipWrapper>
      </div>

      <div class="max-h-[60vh] divide-y divide-border overflow-y-auto" :aria-busy="isLoading">
        <DataTableEmpty v-if="!filteredGroups.length" :type="groups.length > 0 ? 'nomatch' : 'nodata'" />
        <div v-for="group in filteredGroups" :key="group.id" class="flex items-center gap-3 px-2 py-2.5 transition-colors hover:bg-accent/40">
          <Avatar class="size-9 shrink-0">
            <AvatarImage :src="group.iconUrl ?? ''" class="object-cover" />
            <AvatarFallback>
              <Users class="size-4 text-muted-foreground" />
            </AvatarFallback>
          </Avatar>
          <button
            type="button"
            class="min-w-0 flex-1 cursor-pointer truncate text-left text-sm font-medium hover:underline"
            @click="showGroupMemberModerationDialog(group.id)"
            v-text="group.name"
          ></button>
          <TooltipWrapper v-if="group.id in counts" side="top" :content="t('dialog.group_member_moderation.join_requests')">
            <Button
              size="sm"
              variant="ghost"
              class="shrink-0 gap-1.5 tabular-nums"
              data-testid="join-request-count"
              @click="showGroupMemberModerationDialog(group.id, '', 'join')"
            >
              <UserPlus class="size-4 text-muted-foreground" />
              <span>{{ counts[group.id] }}</span>
            </Button>
          </TooltipWrapper>
          <span
            v-else-if="isLoading && hasGroupPermission(group, 'group-invites-manage')"
            class="flex size-8 shrink-0 items-center justify-center text-muted-foreground"
            data-testid="join-request-loading"
          >
            <Spinner class="size-3.5" />
          </span>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import Avatar from "@/components/ui/avatar/Avatar.vue";
import AvatarFallback from "@/components/ui/avatar/AvatarFallback.vue";
import AvatarImage from "@/components/ui/avatar/AvatarImage.vue";
import Button from "@/components/ui/button/Button.vue";
import DataTableEmpty from "@/components/ui/data-table/DataTableEmpty.vue";
import Dialog from "@/components/ui/dialog/Dialog.vue";
import DialogContent from "@/components/ui/dialog/DialogContent.vue";
import DialogHeader from "@/components/ui/dialog/DialogHeader.vue";
import DialogTitle from "@/components/ui/dialog/DialogTitle.vue";
import InputGroupSearch from "@/components/ui/input-group/InputGroupSearch.vue";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import TooltipWrapper from "@/components/ui/tooltip/TooltipWrapper.vue";
import { RefreshCw, UserPlus, Users } from "lucide-vue-next";
import { computed, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";

import { groupRequest } from "../../../api/group";
import { showGroupMemberModerationDialog } from "../../../coordinators/group-dialog-coordinator";
import { hasGroupModerationPermission, hasGroupPermission } from "../../../shared/utils/group";
import { useGroupStore } from "../../../stores/group";
import type { VrcxGroup } from "../../../types/vrcx";

const JOIN_REQUEST_CAP = 100;
const COUNTS_CONCURRENCY = 4;

const props = withDefaults(
  defineProps<{
    visible?: boolean;
  }>(),
  {
    visible: false,
  }
);

const emit = defineEmits<{
  close: [];
}>();

const { t } = useI18n();
const { currentUserGroups } = storeToRefs(useGroupStore());

const groups = computed(() =>
  Array.from(currentUserGroups.value.values()).filter((group): group is VrcxGroup & { id: string } => Boolean(group.id) && hasGroupModerationPermission(group))
);
const search = ref("");
const filteredGroups = computed(() => {
  const q = search.value.trim().toLowerCase();
  return q ? groups.value.filter((group) => group.name?.toLowerCase().includes(q)) : groups.value;
});
const counts = ref<Record<string, number | string>>({});
const isLoading = ref(false);
let countsRequestId = 0;

watch(
  () => props.visible,
  (isVisible) => {
    if (isVisible) {
      void loadCounts().catch((error: unknown) => {
        console.error("Failed to load group join request counts:", error);
      });
    }
  },
  { immediate: true }
);

function isCurrentRequest(requestId: number): boolean {
  return props.visible && requestId === countsRequestId;
}

async function loadCounts() {
  const requestId = ++countsRequestId;
  counts.value = {};
  const targets = groups.value.filter((group) => hasGroupPermission(group, "group-invites-manage"));
  if (!targets.length) {
    isLoading.value = false;
    return;
  }
  isLoading.value = true;
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < targets.length) {
      if (!isCurrentRequest(requestId)) {
        return;
      }
      const group = targets[nextIndex++];
      if (!group) {
        return;
      }
      const args = await groupRequest.getGroupJoinRequests({ groupId: group.id, n: JOIN_REQUEST_CAP, offset: 0, blocked: false }).catch((error: unknown) => {
        console.error("Failed to load group join requests:", error);
        return null;
      });
      if (!isCurrentRequest(requestId)) {
        return;
      }
      if (args) {
        counts.value[group.id] = args.json.length >= JOIN_REQUEST_CAP ? `${JOIN_REQUEST_CAP}+` : args.json.length;
      }
    }
  }

  try {
    const workerCount = Math.min(COUNTS_CONCURRENCY, targets.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
  } finally {
    if (requestId === countsRequestId) {
      isLoading.value = false;
    }
  }
}
</script>
