<template>
  <template v-if="watchState.isLoggedIn">
    <div class="flex flex-col flex-1 h-full min-h-0 min-w-0 overflow-hidden">
      <SidebarProvider
        :open="sidebarOpen"
        :width="visibleNavWidth"
        :width-icon="48"
        class="relative flex-1 h-full min-w-0 min-h-0"
        @update:open="handleSidebarOpenChange"
      >
        <NavMenu />

        <div v-if="sidebarOpen && !isMobile" class="relative w-2 shrink-0">
          <div
            role="separator"
            tabindex="0"
            aria-orientation="vertical"
            :aria-label="t('view.settings.interface.navigation.header')"
            :aria-valuenow="visibleNavWidth"
            :aria-valuemin="minNavWidth"
            :aria-valuemax="maxNavWidth"
            class="absolute inset-y-0 -left-2 z-30 w-6 touch-none cursor-ew-resize select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sidebar-foreground"
            @keydown.left.prevent="adjustNavWidth(-8)"
            @keydown.right.prevent="adjustNavWidth(8)"
            @keydown.home.prevent="adjustNavWidth(-maxNavWidth)"
            @keydown.end.prevent="adjustNavWidth(maxNavWidth)"
            @pointerdown.prevent="startNavResize"
          />
        </div>

        <SidebarInset class="min-w-0 bg-sidebar" @keydown.esc="closeCompactAside">
          <div v-if="isMobile || (compactAside && isSideBarTabShow)" class="flex items-center gap-2 px-2 pt-2">
            <SidebarTrigger v-if="isMobile" />
            <Button
              v-if="isSideBarTabShow"
              ref="friendsTrigger"
              type="button"
              variant="ghost"
              size="sm"
              class="ml-auto"
              aria-controls="friends-pane"
              :aria-expanded="showCompactAside"
              @click="friendsOpen = !friendsOpen"
            >
              <ChevronLeft v-if="showCompactAside" />
              <Users v-else />
              {{ t("side_panel.friends") }}
            </Button>
          </div>
          <ResizablePanelGroup
            direction="horizontal"
            auto-save-id="vrcx-main-layout-right-sidebar"
            :storage="asideLayoutStorage"
            :class="[
              'group/main-layout flex-1 h-full min-w-0',
              { 'aside-collapsed': isAsideCollapsedStatic || compactAside, 'pl-2': isMobile && !showCompactAside },
            ]"
            @layout="handleLayout"
          >
            <template #default>
              <ResizablePanel v-show="!showCompactAside" :default-size="mainDefaultSize" :order="1">
                <RouterView v-slot="{ Component }">
                  <KeepAlive :max="4" :exclude="['ChartsInstance', 'ChartsMutual', 'ChartsHotWorlds', 'DashboardView']">
                    <component :is="Component" />
                  </KeepAlive>
                </RouterView>
              </ResizablePanel>

              <ResizableHandle
                v-show="isSideBarTabShow && !compactAside"
                :disabled="!isSideBarTabShow || compactAside"
                :aria-label="t('side_panel.friends')"
                class="z-20 opacity-0 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-foreground"
              />
              <ResizablePanel
                v-show="compactAside ? showCompactAside : isSideBarTabShow"
                ref="asidePanelRef"
                :inert="!compactAside && isAsideCollapsedStatic"
                :default-size="asideDefaultSize"
                :min-size="asideMinSize"
                :collapsed-size="0"
                collapsible
                :order="2"
                :class="compactAside ? 'min-w-full' : { 'min-w-60 max-w-[min(700px,calc(100%_-_22rem))]': !isAsideCollapsedStatic }"
              >
                <Sidebar id="friends-pane" />
              </ResizablePanel>
            </template>
          </ResizablePanelGroup>
          <TooltipWrapper v-if="showAsideExpandButton" side="left" :content="t('nav_tooltip.expand_sidebar')">
            <Button
              variant="outline"
              size="icon-sm"
              class="absolute right-0 top-1/2 z-30 -translate-y-1/2 rounded-r-none"
              :aria-label="t('nav_tooltip.expand_sidebar')"
              @click="asidePanelRef?.expand()"
            >
              <ChevronLeft />
            </Button>
          </TooltipWrapper>
        </SidebarInset>
      </SidebarProvider>
      <StatusBar />
    </div>

    <MainDialogContainer />
    <InviteGroupDialog v-if="hasOpenedInviteGroup" />
    <GroupEditDialog v-if="hasOpenedGroupEdit" />
    <GroupEventEditDialog v-if="hasOpenedGroupEventEdit" />
    <FullscreenImagePreview v-if="hasOpenedFullscreenImage" />
    <LaunchDialog v-if="hasOpenedLaunch" />
    <LaunchOptionsDialog v-if="hasOpenedLaunchOptions" />
    <FriendImportDialog v-if="hasOpenedFriendImport" />
    <WorldImportDialog v-if="hasOpenedWorldImport" />
    <AvatarImportDialog v-if="hasOpenedAvatarImport" />
    <ChooseFavoriteGroupDialog v-if="hasOpenedFavoriteGroup" />
    <VRChatConfigDialog v-if="hasOpenedVrchatConfig" />
    <PrimaryPasswordDialog v-if="hasOpenedPrimaryPassword" />
    <SendBoopDialog v-if="hasOpenedSendBoop" />
    <InventoryBundleDialog v-if="hasOpenedInventoryBundle" />
    <FreeStoreItemDialog v-if="hasOpenedFreeStoreItem" />
    <ModerationReportDialog v-if="hasOpenedModerationReport" />
    <GlobalToolsDialogs />
    <ChangelogDialog v-if="hasOpenedChangelog" />
    <WhatsNewDialog v-if="hasOpenedWhatsNew" />
    <SpotlightDialog />
  </template>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onUnmounted, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { useMediaQuery, useWindowSize } from "@vueuse/core";
import { ChevronLeft, Users } from "lucide-vue-next";

import Button from "../../components/ui/button/Button.vue";
import ResizableHandle from "../../components/ui/resizable/ResizableHandle.vue";
import ResizablePanel from "../../components/ui/resizable/ResizablePanel.vue";
import ResizablePanelGroup from "../../components/ui/resizable/ResizablePanelGroup.vue";
import SidebarInset from "../../components/ui/sidebar/SidebarInset.vue";
import SidebarProvider from "../../components/ui/sidebar/SidebarProvider.vue";
import SidebarTrigger from "../../components/ui/sidebar/SidebarTrigger.vue";
import { SIDEBAR_MOBILE_QUERY } from "../../components/ui/sidebar/utils";
import { useLazyOpen } from "../../composables/use-lazy-open";
import { useAdvancedSettingsStore } from "../../stores/settings/advanced";
import { useAppearanceSettingsStore } from "../../stores/settings/appearance";
import { useAuthStore } from "../../stores/auth";
import { useFavoriteStore } from "../../stores/favorite";
import { useGalleryStore } from "../../stores/gallery";
import { useGroupStore } from "../../stores/group";
import { useLaunchStore } from "../../stores/launch";
import { useModerationStore } from "../../stores/moderation";
import { useNotificationStore } from "../../stores/notification";
import { useUserStore } from "../../stores/user";
import { useVRCXUpdaterStore } from "../../stores/vrcx-updater";
import { useMainLayoutResizable } from "../../composables/use-main-layout-resizable";
import { watchState } from "../../services/watch-state";

import GlobalToolsDialogs from "../Tools/components/GlobalToolsDialogs.vue";
import MainDialogContainer from "../../components/dialogs/MainDialogContainer.vue";
import NavMenu from "../../components/nav-menu/NavMenu.vue";
import Sidebar from "../Sidebar/Sidebar.vue";
import StatusBar from "../../components/StatusBar.vue";

const AvatarImportDialog = defineAsyncComponent(() => import("../Favorites/dialogs/AvatarImportDialog.vue"));
const ChangelogDialog = defineAsyncComponent(() => import("../Settings/dialogs/ChangelogDialog.vue"));
const ChooseFavoriteGroupDialog = defineAsyncComponent(() => import("../../components/dialogs/ChooseFavoriteGroupDialog.vue"));
const FreeStoreItemDialog = defineAsyncComponent(() => import("../../components/dialogs/FreeStoreItemDialog.vue"));
const FriendImportDialog = defineAsyncComponent(() => import("../Favorites/dialogs/FriendImportDialog.vue"));
const FullscreenImagePreview = defineAsyncComponent(() => import("../../components/FullscreenImagePreview.vue"));
const GroupEditDialog = defineAsyncComponent(() => import("../../components/dialogs/GroupDialog/GroupEditDialog.vue"));
const GroupEventEditDialog = defineAsyncComponent(() => import("../../components/dialogs/GroupDialog/GroupEventEditDialog.vue"));
const InventoryBundleDialog = defineAsyncComponent(() => import("../../components/dialogs/InventoryBundleDialog.vue"));
const InviteGroupDialog = defineAsyncComponent(() => import("../../components/dialogs/InviteGroupDialog.vue"));
const LaunchDialog = defineAsyncComponent(() => import("../../components/dialogs/LaunchDialog.vue"));
const LaunchOptionsDialog = defineAsyncComponent(() => import("../Settings/dialogs/LaunchOptionsDialog.vue"));
const ModerationReportDialog = defineAsyncComponent(() => import("../../components/dialogs/ModerationReportDialog.vue"));
const PrimaryPasswordDialog = defineAsyncComponent(() => import("../Settings/dialogs/PrimaryPasswordDialog.vue"));
const SendBoopDialog = defineAsyncComponent(() => import("../../components/dialogs/SendBoopDialog.vue"));
const VRChatConfigDialog = defineAsyncComponent(() => import("../Settings/dialogs/VRChatConfigDialog.vue"));
const WorldImportDialog = defineAsyncComponent(() => import("../Favorites/dialogs/WorldImportDialog.vue"));
const WhatsNewDialog = defineAsyncComponent(() => import("../../components/onboarding/WhatsNewDialog.vue"));
const SpotlightDialog = defineAsyncComponent(() => import("../../components/onboarding/SpotlightDialog.vue"));

const router = useRouter();
const { t } = useI18n();

const appearanceSettingsStore = useAppearanceSettingsStore();
const advancedSettingsStore = useAdvancedSettingsStore();
const authStore = useAuthStore();
const favoriteStore = useFavoriteStore();
const galleryStore = useGalleryStore();
const groupStore = useGroupStore();
const launchStore = useLaunchStore();
const moderationStore = useModerationStore();
const notificationStore = useNotificationStore();
const userStore = useUserStore();
const vrcxUpdaterStore = useVRCXUpdaterStore();

const hasOpenedInviteGroup = useLazyOpen(() => groupStore.inviteGroupDialog.visible);
const hasOpenedGroupEdit = useLazyOpen(() => groupStore.groupEditDialog.visible);
const hasOpenedGroupEventEdit = useLazyOpen(() => groupStore.groupEventEditDialog.visible);
const hasOpenedFullscreenImage = useLazyOpen(() => galleryStore.fullscreenImageDialog.visible);
const hasOpenedLaunch = useLazyOpen(() => launchStore.launchDialogData.visible);
const hasOpenedLaunchOptions = useLazyOpen(() => launchStore.isLaunchOptionsDialogVisible);
const hasOpenedFriendImport = useLazyOpen(() => favoriteStore.friendImportDialogVisible);
const hasOpenedWorldImport = useLazyOpen(() => favoriteStore.worldImportDialogVisible);
const hasOpenedAvatarImport = useLazyOpen(() => favoriteStore.avatarImportDialogVisible);
const hasOpenedFavoriteGroup = useLazyOpen(() => favoriteStore.favoriteDialog.visible);
const hasOpenedVrchatConfig = useLazyOpen(() => advancedSettingsStore.isVRChatConfigDialogVisible);
const hasOpenedPrimaryPassword = useLazyOpen(() => authStore.enablePrimaryPasswordDialog.visible);
const hasOpenedSendBoop = useLazyOpen(() => userStore.sendBoopDialog.visible);
const hasOpenedInventoryBundle = useLazyOpen(() => notificationStore.inventoryBundleDialog.visible);
const hasOpenedFreeStoreItem = useLazyOpen(() => notificationStore.freeStoreItemDialog.visible);
const hasOpenedModerationReport = useLazyOpen(() => moderationStore.moderationReportDialog.visible);
const hasOpenedChangelog = useLazyOpen(() => vrcxUpdaterStore.changeLogDialog.visible);
const hasOpenedWhatsNew = useLazyOpen(() => vrcxUpdaterStore.whatsNewDialog.visible);
const { navWidth, isNavCollapsed } = storeToRefs(appearanceSettingsStore);

const sidebarOpen = computed(() => !isNavCollapsed.value);
const isMobile = useMediaQuery(SIDEBAR_MOBILE_QUERY);
const { width } = useWindowSize();
const minNavWidth = 64;
const maxNavWidth = computed(() => Math.max(minNavWidth, Math.min(480, width.value - 360)));
const visibleNavWidth = computed(() => Math.min(navWidth.value, maxNavWidth.value));
const compactAside = computed(() => isMobile.value || width.value - (sidebarOpen.value ? visibleNavWidth.value + 8 : 48) < 600);

function adjustNavWidth(delta: number) {
  appearanceSettingsStore.setNavWidth(Math.max(minNavWidth, Math.min(maxNavWidth.value, visibleNavWidth.value + delta)));
}

const handleSidebarOpenChange = (isOpen: boolean) => {
  appearanceSettingsStore.setNavCollapsed(!isOpen);
};

let isResizingNav = false;
let cleanupNavResize: (() => void) | null = null;

const startNavResize = (event: PointerEvent) => {
  if (!sidebarOpen.value || event.button !== 0 || isResizingNav) {
    return;
  }

  isResizingNav = true;
  const grabOffset = event.clientX - visibleNavWidth.value;
  const prevUserSelect = document.body.style.userSelect;
  const prevCursor = document.body.style.cursor;
  document.body.style.userSelect = "none";
  document.body.style.cursor = "col-resize";

  const handleMove = (e: PointerEvent) => {
    if (!isResizingNav) {
      return;
    }
    appearanceSettingsStore.setNavWidth(Math.max(minNavWidth, Math.min(maxNavWidth.value, e.clientX - grabOffset)));
  };

  const handleUp = () => {
    isResizingNav = false;
    document.body.style.userSelect = prevUserSelect;
    document.body.style.cursor = prevCursor;
    window.removeEventListener("pointermove", handleMove);
    window.removeEventListener("pointerup", handleUp);
    window.removeEventListener("pointercancel", handleUp);
    window.removeEventListener("blur", handleUp);
    cleanupNavResize = null;
  };

  window.addEventListener("pointermove", handleMove);
  window.addEventListener("pointerup", handleUp);
  window.addEventListener("pointercancel", handleUp);
  window.addEventListener("blur", handleUp);
  cleanupNavResize = handleUp;
};

onUnmounted(() => {
  cleanupNavResize?.();
});

const { asideDefaultSize, asideMinSize, mainDefaultSize, handleLayout, isAsideCollapsedStatic, isSideBarTabShow } = useMainLayoutResizable();

type AsidePanelHandle = {
  expand: () => void;
  collapse: () => void;
  isCollapsed: boolean;
};

const asidePanelRef = ref<AsidePanelHandle | null>(null);
const showAsideExpandButton = computed(() => !compactAside.value && isSideBarTabShow.value && isAsideCollapsedStatic.value);
const friendsOpen = ref(false);
const friendsTrigger = ref<{ $el: HTMLButtonElement } | null>(null);
const showCompactAside = computed(() => compactAside.value && isSideBarTabShow.value && friendsOpen.value);

watch([compactAside, router.currentRoute], () => {
  friendsOpen.value = false;
});

function closeCompactAside(event: KeyboardEvent) {
  if (!showCompactAside.value || event.defaultPrevented) {
    return;
  }
  friendsOpen.value = false;
  friendsTrigger.value?.$el.focus();
}
let isAsideRestorePending = false;

const asideLayoutStorage = {
  getItem: (name: string) => localStorage.getItem(name),
  setItem: (name: string, value: string) => {
    if (isSideBarTabShow.value && !compactAside.value) {
      localStorage.setItem(name, value);
    }
  },
};

watch(isSideBarTabShow, async (isVisible) => {
  if (!isVisible) {
    isAsideRestorePending = asidePanelRef.value?.isCollapsed === false;
  }

  await nextTick();
  if (isVisible) {
    if (isAsideRestorePending) {
      asidePanelRef.value?.expand();
    }
  } else {
    asidePanelRef.value?.collapse();
  }
});

watch(
  () => watchState.isLoggedIn,
  (isLoggedIn) => {
    if (!isLoggedIn) {
      void router.replace({ name: "login" }).catch((error: unknown) => console.error("Failed to redirect to login", error));
    }
  },
  { immediate: true }
);
</script>
