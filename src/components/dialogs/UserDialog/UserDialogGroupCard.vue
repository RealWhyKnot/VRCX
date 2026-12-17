<template>
  <button
    type="button"
    class="box-border flex items-center p-1.5 text-left text-[13px] cursor-pointer w-full sm:w-41.75 max-w-full rounded-md hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    :title="group.name || group.id"
    :disabled="!group.id"
    @click="handleViewDetails"
  >
    <span class="relative inline-block flex-none size-9 mr-2.5">
      <Avatar class="size-9">
        <AvatarImage :src="group.iconUrl ?? ''" class="object-cover" />
        <AvatarFallback>
          <Users class="size-4 text-muted-foreground" />
        </AvatarFallback>
      </Avatar>
    </span>
    <span class="flex-1 overflow-hidden">
      <span class="block truncate font-medium leading-4.5" v-text="group.name || group.id"></span>
      <span class="truncate text-xs inline-flex! items-center">
        <TooltipWrapper v-if="group.isRepresenting" side="top" :content="t('dialog.group.members.representing')">
          <Tag class="mr-1.5" />
        </TooltipWrapper>
        <TooltipWrapper v-if="memberVisibility !== 'visible'" side="top">
          <template #content>
            <span>{{ t("dialog.group.members.visibility") }} {{ memberVisibility }}</span>
          </template>
          <Eye class="mr-1.5" />
        </TooltipWrapper>
        <span v-if="group.memberCount != null">({{ group.memberCount }})</span>
      </span>
    </span>
  </button>
</template>

<script setup lang="ts">
import { Eye, Tag, Users } from "lucide-vue-next";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import Avatar from "@/components/ui/avatar/Avatar.vue";
import AvatarFallback from "@/components/ui/avatar/AvatarFallback.vue";
import AvatarImage from "@/components/ui/avatar/AvatarImage.vue";

import { showGroupDialog } from "../../../coordinators/group-dialog-coordinator";
import type { UserDialogGroup } from "../../../stores/user-state";

const { t } = useI18n();

const props = defineProps<{
  group: UserDialogGroup;
}>();

const memberVisibility = computed(() => {
  if (props.group.memberVisibility) {
    return props.group.memberVisibility;
  }
  if (props.group.myMember?.visibility) {
    return props.group.myMember.visibility;
  }
  return "visible";
});

function handleViewDetails() {
  if (props.group.id) showGroupDialog(props.group.id);
}
</script>
