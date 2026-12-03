<template>
  <ContextMenuContent class="z-12000">
    <ContextMenuItem :disabled="!hasGroupPermission(groupRef, 'group-audit-view')" @click="emit('show-history', userId, displayName)">
      <History class="size-4" />
      {{ t("dialog.group_member_moderation.group_history") }}
    </ContextMenuItem>
    <ContextMenuItem @click="showModerationReportDialog({ type: 'user', contentId: userId, contentName: displayName })">
      <Flag class="size-4" />
      {{ t("dialog.user.actions.report_user") }}
    </ContextMenuItem>
  </ContextMenuContent>
</template>

<script setup lang="ts">
import ContextMenuContent from "@/components/ui/context-menu/ContextMenuContent.vue";
import ContextMenuItem from "@/components/ui/context-menu/ContextMenuItem.vue";
import { Flag, History } from "lucide-vue-next";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { hasGroupPermission } from "@/shared/utils/group";
import { useModerationStore } from "@/stores/moderation";
import type { ModerationRow } from "./group-moderation-types";

const props = defineProps<{
  member: ModerationRow;
  groupRef: { myMember?: { permissions?: readonly string[] | null } | null };
}>();

const emit = defineEmits<{
  "show-history": [userId: string, displayName: string];
}>();

const { t } = useI18n();
const { showModerationReportDialog } = useModerationStore();
const userId = computed(() => props.member.userId ?? "");
const displayName = computed(() => props.member.user?.displayName ?? props.member.$displayName ?? "");
</script>
