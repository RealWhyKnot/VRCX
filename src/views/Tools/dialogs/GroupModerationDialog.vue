<template>
  <Dialog :open="visible" @update:open="(open) => !open && emit('close')">
    <DialogContent class="sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>{{ t("dialog.group_moderation.header") }}</DialogTitle>
      </DialogHeader>

      <div class="flex items-center gap-2">
        <InputGroupSearch v-model="search" size="sm" class="flex-1" :placeholder="t('dialog.group_moderation.search_placeholder')" />
        <TooltipWrapper side="top" :content="t('common.actions.refresh')">
          <Button size="sm" variant="outline" :aria-label="t('common.actions.refresh')" :disabled="isLoading" @click="loadCounts">
            <RefreshCw class="size-4" :class="{ 'animate-spin': isLoading }" />
          </Button>
        </TooltipWrapper>
      </div>

      <div class="max-h-[60vh] overflow-y-auto">
        <DataTableEmpty v-if="!filteredGroups.length" type="nodata" />
        <div v-for="group in filteredGroups" :key="group.id" class="flex items-center gap-3 border-b py-2 last:border-b-0">
          <Avatar class="size-9 flex-none">
            <AvatarImage :src="group.iconUrl ?? ''" class="object-cover" />
            <AvatarFallback>
              <Users class="size-4 text-muted-foreground" />
            </AvatarFallback>
          </Avatar>
          <button
            type="button"
            class="min-w-0 flex-1 truncate text-left text-sm font-medium hover:underline cursor-pointer"
            @click="showGroupMemberModerationDialog(group.id)"
            v-text="group.name"
          ></button>
          <TooltipWrapper v-if="group.id in counts" side="top" :content="t('dialog.group_member_moderation.join_requests')">
            <Button size="sm" variant="ghost" data-testid="join-request-count" @click="showGroupMemberModerationDialog(group.id, '', 'join')">
              <UserPlus class="size-4" />
              {{ counts[group.id] }}
            </Button>
          </TooltipWrapper>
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
  }
);

async function loadCounts() {
  const requestId = ++countsRequestId;
  counts.value = {};
  isLoading.value = true;
  try {
    for (const group of groups.value) {
      if (!props.visible) {
        break;
      }
      if (!hasGroupPermission(group, "group-invites-manage")) {
        continue;
      }
      const args = await groupRequest.getGroupJoinRequests({ groupId: group.id, n: JOIN_REQUEST_CAP, offset: 0, blocked: false }).catch((error: unknown) => {
        console.error("Failed to load group join requests:", error);
        return null;
      });
      if (requestId !== countsRequestId) {
        return;
      }
      if (args) {
        counts.value[group.id] = args.json.length >= JOIN_REQUEST_CAP ? `${JOIN_REQUEST_CAP}+` : args.json.length;
      }
    }
  } finally {
    if (requestId === countsRequestId) {
      isLoading.value = false;
    }
  }
}
</script>
