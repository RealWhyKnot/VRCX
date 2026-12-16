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
                  <KeepAlive exclude="ChartsInstance, ChartsMutual">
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
    <InviteGroupDialog />
    <GroupEditDialog />
    <GroupEventEditDialog />
    <FullscreenImagePreview />
    <LaunchDialog />
    <LaunchOptionsDialog />
    <FriendImportDialog />
    <WorldImportDialog />
    <AvatarImportDialog />
    <ChooseFavoriteGroupDialog />
    <VRChatConfigDialog />
    <PrimaryPasswordDialog />
    <SendBoopDialog />
    <InventoryBundleDialog />
    <FreeStoreItemDialog />
    <ModerationReportDialog />
    <GlobalToolsDialogs />
    <ChangelogDialog />
    <WhatsNewDialog />
    <SpotlightDialog />
  </template>
</template>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from "vue";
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
import { useAppearanceSettingsStore } from "../../stores/settings/appearance";
import { useMainLayoutResizable } from "../../composables/use-main-layout-resizable";
import { watchState } from "../../services/watch-state";

import AvatarImportDialog from "../Favorites/dialogs/AvatarImportDialog.vue";
import ChangelogDialog from "../Settings/dialogs/ChangelogDialog.vue";
import ChooseFavoriteGroupDialog from "../../components/dialogs/ChooseFavoriteGroupDialog.vue";
import FreeStoreItemDialog from "../../components/dialogs/FreeStoreItemDialog.vue";
import FriendImportDialog from "../Favorites/dialogs/FriendImportDialog.vue";
import FullscreenImagePreview from "../../components/FullscreenImagePreview.vue";
import GlobalToolsDialogs from "../Tools/components/GlobalToolsDialogs.vue";
import GroupEditDialog from "../../components/dialogs/GroupDialog/GroupEditDialog.vue";
import GroupEventEditDialog from "../../components/dialogs/GroupDialog/GroupEventEditDialog.vue";
import InventoryBundleDialog from "../../components/dialogs/InventoryBundleDialog.vue";
import InviteGroupDialog from "../../components/dialogs/InviteGroupDialog.vue";
import LaunchDialog from "../../components/dialogs/LaunchDialog.vue";
import LaunchOptionsDialog from "../Settings/dialogs/LaunchOptionsDialog.vue";
import MainDialogContainer from "../../components/dialogs/MainDialogContainer.vue";
import ModerationReportDialog from "../../components/dialogs/ModerationReportDialog.vue";
import NavMenu from "../../components/nav-menu/NavMenu.vue";
import PrimaryPasswordDialog from "../Settings/dialogs/PrimaryPasswordDialog.vue";
import SendBoopDialog from "../../components/dialogs/SendBoopDialog.vue";
import Sidebar from "../Sidebar/Sidebar.vue";
import StatusBar from "../../components/StatusBar.vue";
import VRChatConfigDialog from "../Settings/dialogs/VRChatConfigDialog.vue";
import WorldImportDialog from "../Favorites/dialogs/WorldImportDialog.vue";
import WhatsNewDialog from "../../components/onboarding/WhatsNewDialog.vue";
import SpotlightDialog from "../../components/onboarding/SpotlightDialog.vue";

const router = useRouter();
const { t } = useI18n();

const appearanceSettingsStore = useAppearanceSettingsStore();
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
