<template>
  <div class="@container flex min-w-0 flex-col gap-2" :class="kind === 'charts' ? 'h-full min-h-80' : undefined">
    <ToggleGroup
      class="max-w-full flex-nowrap @max-[23rem]:w-full @max-[23rem]:[&>button]:grow @max-[23rem]:[&>button]:px-0.5 @max-[23rem]:[&>button]:text-xs @max-[23rem]:[&>button]:tracking-tight"
      type="single"
      variant="outline"
      size="sm"
      :model-value="kind"
      @update:model-value="selectKind"
    >
      <ToggleGroupItem value="charts">{{ t("nav_tooltip.charts") }}</ToggleGroupItem>
      <ToggleGroupItem value="instances" data-testid="history-instances">{{ t("dialog.user.where_seen.header") }}</ToggleGroupItem>
      <ToggleGroupItem value="avatar">{{ t("dialog.user.avatars.header") }}</ToggleGroupItem>
      <ToggleGroupItem value="profile">{{ t("dialog.retained_history.profile") }}</ToggleGroupItem>
      <ToggleGroupItem v-if="isFriend" value="platform">{{ t("dialog.avatar.info.platform") }}</ToggleGroupItem>
    </ToggleGroup>
    <div v-show="kind === 'charts'" class="min-h-0 flex-1"><slot /></div>
    <UserDialogInstancesTab v-if="kind === 'instances'" class="rounded-xl bg-(--profile-card) p-2" :user-id="userId" :is-active="isActive" />
    <RetainedHistoryTable
      v-else-if="isActive && userId && kind !== 'charts'"
      :key="kind"
      class="rounded-xl bg-(--profile-card) p-2"
      :kind="kind"
      :user-id="userId"
      :display-name="displayName"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import ToggleGroup from "@/components/ui/toggle-group/ToggleGroup.vue";
import ToggleGroupItem from "@/components/ui/toggle-group/ToggleGroupItem.vue";
import RetainedHistoryTable from "@/components/history/RetainedHistoryTable.vue";
import { useUserStore } from "@/stores/user";
import UserDialogInstancesTab from "./UserDialogInstancesTab.vue";
import { isWhereSeenPending } from "./composables/use-where-seen";

type HistoryView = "charts" | "instances" | "avatar" | "profile" | "platform";

const props = defineProps<{ userId: string; isFriend: boolean; isActive: boolean }>();
const { t } = useI18n();
const userStore = useUserStore();
const kind = ref<HistoryView>("charts");
const displayName = computed(() => {
  if (props.userId === userStore.currentUser.id) return userStore.currentUser.displayName;
  return userStore.userDialog.id === props.userId ? userStore.userDialog.ref.displayName : undefined;
});
watch(
  () => props.userId,
  () => {
    kind.value = "charts";
  },
  { flush: "sync" }
);
watch(
  isWhereSeenPending,
  (isPending) => {
    if (isPending) kind.value = "instances";
  },
  { immediate: true }
);
function selectKind(value: unknown) {
  if (value === "charts" || value === "instances" || value === "avatar" || value === "profile" || (value === "platform" && props.isFriend)) kind.value = value;
}
watch(
  () => props.isFriend,
  (isFriend) => {
    if (!isFriend && kind.value === "platform") kind.value = "charts";
  },
  { flush: "sync" }
);
</script>
