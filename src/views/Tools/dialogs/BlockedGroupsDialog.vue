<template>
  <Dialog :open="isBlockedGroupsDialogVisible" @update:open="(open) => !open && closeDialog()">
    <DialogContent class="sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>{{ t("dialog.blocked_groups.header") }}</DialogTitle>
      </DialogHeader>

      <div class="flex items-center">
        <Button size="sm" variant="outline" class="ml-auto" :disabled="isLoading" @click="loadGroups">
          <RefreshCw class="size-4" :class="{ 'animate-spin': isLoading }" />
        </Button>
      </div>

      <div class="max-h-[60vh] overflow-y-auto">
        <DataTableEmpty v-if="!groups.length && !isLoading" type="nodata" />
        <div v-for="group in groups" :key="group.id" class="flex items-center gap-3 border-b py-2 last:border-b-0">
          <Avatar class="size-9 flex-none">
            <AvatarImage v-if="group.iconUrl" :src="group.iconUrl" class="object-cover" />
            <AvatarFallback>
              <Users class="size-4 text-muted-foreground" />
            </AvatarFallback>
          </Avatar>
          <div class="min-w-0 flex-1 text-sm">
            <button
              type="button"
              class="block max-w-full truncate font-medium hover:underline cursor-pointer"
              @click="showGroupDialog(group.id)"
              v-text="group.name"
            ></button>
            <div class="truncate text-xs text-muted-foreground">{{ group.shortCode }}.{{ group.discriminator }} · {{ group.memberCount }}</div>
          </div>
          <Button size="sm" variant="outline" @click="unblockGroup(group)">
            {{ t("dialog.blocked_groups.unblock") }}
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import Avatar from "@/components/ui/avatar/Avatar.vue";
import AvatarFallback from "@/components/ui/avatar/AvatarFallback.vue";
import AvatarImage from "@/components/ui/avatar/AvatarImage.vue";
import Dialog from "@/components/ui/dialog/Dialog.vue";
import DialogContent from "@/components/ui/dialog/DialogContent.vue";
import DialogHeader from "@/components/ui/dialog/DialogHeader.vue";
import DialogTitle from "@/components/ui/dialog/DialogTitle.vue";
import { RefreshCw, Users } from "lucide-vue-next";
import { ref, watch } from "vue";
import Button from "@/components/ui/button/Button.vue";
import DataTableEmpty from "@/components/ui/data-table/DataTableEmpty.vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";

import { useModalStore } from "../../../stores/modal";
import { useUserStore } from "../../../stores/user";
import { logError } from "../../../stores/vrcx-messages";
import { groupRequest } from "../../../api/group";
import { showGroupDialog } from "../../../coordinators/group-dialog-coordinator";
import { hasGroupId, type GroupRow } from "./group-rows";

const props = withDefaults(
  defineProps<{
    isBlockedGroupsDialogVisible?: boolean | undefined;
  }>(),
  {
    isBlockedGroupsDialogVisible: false,
  }
);

const emit = defineEmits<{
  close: [];
}>();

const { t } = useI18n();
const modalStore = useModalStore();
const { currentUser } = storeToRefs(useUserStore());

const groups = ref<GroupRow[]>([]);
const isLoading = ref(false);

watch(
  () => props.isBlockedGroupsDialogVisible,
  (isVisible) => {
    if (isVisible) {
      void loadGroups().catch(logError);
    }
  },
  { immediate: true }
);

function closeDialog() {
  emit("close");
}

async function loadGroups() {
  groups.value = [];
  isLoading.value = true;
  try {
    const { json } = await groupRequest.getMyGroupsByStatus({ membershipStatus: "userblocked" });
    groups.value = json.filter(hasGroupId);
  } finally {
    isLoading.value = false;
  }
}

async function unblockGroup(group: GroupRow) {
  const { ok } = await modalStore.confirm({
    title: t("confirm.title"),
    description: t("confirm.unblock_group"),
  });
  if (!ok) {
    return;
  }
  await groupRequest.unblockGroup({ groupId: group.id, userId: currentUser.value.id });
  groups.value = groups.value.filter((g) => g.id !== group.id);
}
</script>
