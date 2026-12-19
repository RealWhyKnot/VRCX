<script setup lang="ts">
import Breadcrumb from "@/components/ui/breadcrumb/Breadcrumb.vue";
import BreadcrumbEllipsis from "@/components/ui/breadcrumb/BreadcrumbEllipsis.vue";
import BreadcrumbItem from "@/components/ui/breadcrumb/BreadcrumbItem.vue";
import BreadcrumbLink from "@/components/ui/breadcrumb/BreadcrumbLink.vue";
import BreadcrumbList from "@/components/ui/breadcrumb/BreadcrumbList.vue";
import BreadcrumbPage from "@/components/ui/breadcrumb/BreadcrumbPage.vue";
import BreadcrumbSeparator from "@/components/ui/breadcrumb/BreadcrumbSeparator.vue";
import { useAvatarStore } from "@/stores/avatar";
import { useGroupStore } from "@/stores/group";
import { useInstanceStore } from "@/stores/instance";
import { useUiStore } from "@/stores/ui";
import { useUserStore } from "@/stores/user";
import { useWorldStore } from "@/stores/world";
import { useAppearanceSettingsStore } from "@/stores/settings/appearance";
import DropdownMenu from "@/components/ui/dropdown-menu/DropdownMenu.vue";
import DropdownMenuContent from "@/components/ui/dropdown-menu/DropdownMenuContent.vue";
import DropdownMenuItem from "@/components/ui/dropdown-menu/DropdownMenuItem.vue";
import DropdownMenuTrigger from "@/components/ui/dropdown-menu/DropdownMenuTrigger.vue";
import Dialog from "@/components/ui/dialog/Dialog.vue";
import DialogContent from "@/components/ui/dialog/DialogContent.vue";
import { ArrowLeft } from "lucide-vue-next";
import Button from "@/components/ui/button/Button.vue";
import TooltipWrapper from "@/components/ui/tooltip/TooltipWrapper.vue";
import { computed, defineAsyncComponent, ref } from "vue";
import { storeToRefs } from "pinia";

import { getReadableProfileThemeColor } from "@/shared/utils/user";
import { profileBackgrounds } from "@/shared/constants/backgrounds";

const AvatarDialog = defineAsyncComponent(() => import("./AvatarDialog/AvatarDialog.vue"));
const GroupDialog = defineAsyncComponent(() => import("./GroupDialog/GroupDialog.vue"));
const PreviousInstancesInfoDialog = defineAsyncComponent(() => import("./PreviousInstancesDialog/PreviousInstancesInfoDialog.vue"));
const PreviousInstancesListDialog = defineAsyncComponent(() => import("./PreviousInstancesDialog/PreviousInstancesListDialog.vue"));
const UserDialog = defineAsyncComponent(() => import("./UserDialog/UserDialog.vue"));
const WorldDialog = defineAsyncComponent(() => import("./WorldDialog/WorldDialog.vue"));
const GroupMemberModerationDialog = defineAsyncComponent(() => import("./GroupDialog/GroupMemberModerationDialog.vue"));
const GroupRolesDialog = defineAsyncComponent(() => import("./GroupDialog/GroupRolesDialog.vue"));

const avatarStore = useAvatarStore();
const groupStore = useGroupStore();
const instanceStore = useInstanceStore();
const uiStore = useUiStore();
const userStore = useUserStore();
const worldStore = useWorldStore();
const appearanceSettingsStore = useAppearanceSettingsStore();

const { previousInstancesInfoDialog, previousInstancesListDialog } = storeToRefs(instanceStore);

type UserDialogPreviousIds = {
  mutualFriend: string | null;
  group: string | null;
  avatar: string | null;
  world: string | null;
  favoriteWorld: string | null;
};

const previousIds = ref<{ userDialog: UserDialogPreviousIds }>({
  userDialog: {
    mutualFriend: null,
    group: null,
    avatar: null,
    world: null,
    favoriteWorld: null,
  },
});

function updateUserPreviousId(key: keyof UserDialogPreviousIds, value: string | null) {
  previousIds.value.userDialog[key] = value;
}

const dialogCrumbs = computed(() => uiStore.dialogCrumbs);
const activeType = computed(() => {
  const type = (() => {
    if (previousInstancesInfoDialog.value.visible) {
      return "previous-instances-info";
    }
    if (previousInstancesListDialog.value.visible) {
      return `previous-instances-${previousInstancesListDialog.value.variant}`;
    }
    if (userStore.userDialog.visible) {
      return "user";
    }
    if (worldStore.worldDialog.visible) {
      return "world";
    }
    if (avatarStore.avatarDialog.visible) {
      return "avatar";
    }
    if (groupStore.groupDialog.visible) {
      return "group";
    }
    if (groupStore.groupMemberModeration.visible) {
      return "group-member-moderation";
    }
    if (groupStore.groupRolesDialog.visible) {
      return "group-roles";
    }
    return null;
  })();
  return type;
});
const activeComponent = computed(() => {
  switch (activeType.value) {
    case "user":
      return UserDialog;
    case "world":
      return WorldDialog;
    case "avatar":
      return AvatarDialog;
    case "group":
      return GroupDialog;
    case "previous-instances-info":
      return PreviousInstancesInfoDialog;
    case "previous-instances-user":
      return PreviousInstancesListDialog;
    case "previous-instances-world":
      return PreviousInstancesListDialog;
    case "previous-instances-group":
      return PreviousInstancesListDialog;
    case "group-member-moderation":
      return GroupMemberModerationDialog;
    case "group-roles":
      return GroupRolesDialog;
    case null:
    default:
      return null;
  }
});
const activeComponentProps = computed(() => {
  switch (activeType.value) {
    case "user":
      return { previousIds: previousIds.value.userDialog, updatePreviousId: updateUserPreviousId };
    case "previous-instances-user":
      return { variant: "user" };
    case "previous-instances-world":
      return { variant: "world" };
    case "previous-instances-group":
      return { variant: "group" };
    case null:
    default:
      return {};
  }
});
const isOpen = computed({
  get: () => activeComponent.value !== null,
  set: (isVisible: boolean) => {
    if (!isVisible) {
      uiStore.closeMainDialog();
    }
  },
});

const dialogClass = computed(() => {
  switch (activeType.value) {
    case "user":
    case "group":
    case "world":
    case "avatar":
      return "x-dialog translate-y-0 sm:max-w-270 overflow-hidden flex flex-col";
    case "group-member-moderation":
    case "group-roles":
      return "x-dialog translate-y-0 max-w-none flex flex-col sm:min-w-[90vw] sm:max-w-[90vw] sm:min-h-[80vh] sm:max-h-[80vh]";
    case "previous-instances-info":
    case "previous-instances-user":
    case "previous-instances-world":
    case "previous-instances-group":
      return "x-dialog translate-y-0 sm:max-w-250";
    case null:
    default:
      return "x-dialog translate-y-0 sm:max-w-235 overflow-hidden flex flex-col";
  }
});

const shouldShowBreadcrumbs = computed(() => dialogCrumbs.value.length > 1);
const shouldCollapseBreadcrumbs = computed(() => dialogCrumbs.value.length > 5);
const middleBreadcrumbs = computed(() => {
  if (!shouldCollapseBreadcrumbs.value) {
    return [];
  }
  return dialogCrumbs.value.slice(1, -2);
});
function crumbLabel(crumb: { label?: string | undefined; id?: string | undefined } | undefined) {
  if (crumb?.label) {
    return crumb.label;
  }
  return crumb?.id ?? "";
}

const backCrumbLabel = computed(() => {
  if (dialogCrumbs.value.length < 2) {
    return "";
  }
  return crumbLabel(dialogCrumbs.value[dialogCrumbs.value.length - 2]);
});

function handleBreadcrumbClick(index: number) {
  uiStore.handleBreadcrumbClick(index);
}

const dialogStyle = computed(() => {
  if (activeType.value !== "user" || !appearanceSettingsStore.displayVRCProfileBackgrounds) {
    return {};
  }

  const userDialogBaseStyle = {
    overflow: "hidden",
    backgroundClip: "padding-box",
  };

  const opacity = -appearanceSettingsStore.profileBackgroundOpacity + 1;
  const textureOverlay = appearanceSettingsStore.isDarkMode ? `rgba(0, 0, 0, ${opacity})` : `rgba(255, 255, 255, ${opacity})`;
  if (userStore.userDialog.publicProfileRef?.backgroundType === "gradient") {
    const bgTopColor = getReadableProfileThemeColor(
      `#${userStore.userDialog.publicProfileRef.backgroundGradientTop}`,
      "var(--background)",
      !appearanceSettingsStore.isDarkMode
    );
    const bgBottomColor = getReadableProfileThemeColor(
      `#${userStore.userDialog.publicProfileRef.backgroundGradientBottom}`,
      "var(--background)",
      !appearanceSettingsStore.isDarkMode
    );
    return {
      ...userDialogBaseStyle,
      backgroundImage: `linear-gradient(${textureOverlay}, ${textureOverlay}), linear-gradient(180deg, ${bgTopColor}, ${bgBottomColor})`,
    };
  }
  if (userStore.userDialog.publicProfileRef?.backgroundType === "texture") {
    const bg = profileBackgrounds.find((b) => b.id === userStore.userDialog.publicProfileRef?.backgroundTextureId);
    if (!bg) {
      return userDialogBaseStyle;
    }
    return {
      ...userDialogBaseStyle,
      backgroundImage: `linear-gradient(${textureOverlay}, ${textureOverlay}), url(${bg.url})`,
      backgroundSize: "cover",
      backgroundPosition: "top center",
      backgroundRepeat: "no-repeat",
    };
  }
  return userDialogBaseStyle;
});
</script>

<template>
  <Dialog v-if="isOpen" v-model:open="isOpen">
    <DialogContent class="top-[10vh]" :class="dialogClass" :show-close-button="false" :style="dialogStyle">
      <Breadcrumb v-if="shouldShowBreadcrumbs" class="mb-2 flex-shrink-0 rounded-xl bg-(--profile-card) w-fit pr-4">
        <BreadcrumbList>
          <TooltipWrapper :content="backCrumbLabel" :disabled="!backCrumbLabel" :delay-duration="500">
            <Button variant="ghost" size="icon-sm" @click="handleBreadcrumbClick(dialogCrumbs.length - 2)">
              <ArrowLeft />
              <span class="sr-only">{{ backCrumbLabel }}</span>
            </Button>
          </TooltipWrapper>
          <template v-if="shouldCollapseBreadcrumbs">
            <BreadcrumbItem>
              <TooltipWrapper :content="dialogCrumbs[0]?.label || dialogCrumbs[0]?.id" :delay-duration="500">
                <BreadcrumbLink as-child>
                  <Button type="button" variant="ghost" size="sm" class="max-w-40 justify-start text-left" @click="handleBreadcrumbClick(0)">
                    <span class="truncate">{{ dialogCrumbs[0]?.label || dialogCrumbs[0]?.id }}</span>
                  </Button>
                </BreadcrumbLink>
              </TooltipWrapper>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <DropdownMenu>
                <DropdownMenuTrigger class="flex items-center gap-1">
                  <BreadcrumbEllipsis class="h-4 w-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuItem v-for="(crumb, index) in middleBreadcrumbs" :key="`${crumb.type}-${crumb.id}`" @click="handleBreadcrumbClick(index + 1)">
                    {{ crumb.label || crumb.id }}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <TooltipWrapper :content="dialogCrumbs[dialogCrumbs.length - 2]?.label || dialogCrumbs[dialogCrumbs.length - 2]?.id" :delay-duration="500">
                <BreadcrumbLink as-child>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    class="max-w-40 justify-start text-left"
                    @click="handleBreadcrumbClick(dialogCrumbs.length - 2)"
                  >
                    <span class="truncate">{{ dialogCrumbs[dialogCrumbs.length - 2]?.label || dialogCrumbs[dialogCrumbs.length - 2]?.id }}</span>
                  </Button>
                </BreadcrumbLink>
              </TooltipWrapper>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <TooltipWrapper :content="dialogCrumbs[dialogCrumbs.length - 1]?.label || dialogCrumbs[dialogCrumbs.length - 1]?.id" :delay-duration="500">
                <BreadcrumbPage class="max-w-40 truncate">
                  {{ dialogCrumbs[dialogCrumbs.length - 1]?.label || dialogCrumbs[dialogCrumbs.length - 1]?.id }}
                </BreadcrumbPage>
              </TooltipWrapper>
            </BreadcrumbItem>
          </template>
          <template v-else>
            <template v-for="(crumb, index) in dialogCrumbs" :key="`${crumb.type}-${crumb.id}`">
              <BreadcrumbItem>
                <TooltipWrapper :content="crumb.label || crumb.id" :delay-duration="500">
                  <BreadcrumbLink v-if="index < dialogCrumbs.length - 1" as-child>
                    <Button type="button" variant="ghost" size="sm" class="max-w-40 justify-start text-left" @click="handleBreadcrumbClick(index)">
                      <span class="truncate">{{ crumb.label || crumb.id }}</span>
                    </Button>
                  </BreadcrumbLink>
                  <BreadcrumbPage v-else class="max-w-40 truncate">
                    {{ crumb.label || crumb.id }}
                  </BreadcrumbPage>
                </TooltipWrapper>
              </BreadcrumbItem>
              <BreadcrumbSeparator v-if="index < dialogCrumbs.length - 1" />
            </template>
          </template>
        </BreadcrumbList>
      </Breadcrumb>

      <component :is="activeComponent" v-if="activeComponent" v-bind="activeComponentProps" :key="activeType ?? ''" />
    </DialogContent>
  </Dialog>
</template>
