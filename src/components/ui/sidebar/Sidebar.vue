<script setup lang="ts">
import type { ClassValue } from "clsx";
import { watch } from "vue";
import { useI18n } from "vue-i18n";
import Sheet from "@/components/ui/sheet/Sheet.vue";
import SheetContent from "@/components/ui/sheet/SheetContent.vue";
import { cn } from "@/lib/utils";

import SheetHeader from "@/components/ui/sheet/SheetHeader.vue";
import SheetTitle from "@/components/ui/sheet/SheetTitle.vue";

import { SIDEBAR_WIDTH_MOBILE, useSidebar } from "./utils";

defineOptions({
  name: "UiSidebar",
  inheritAttrs: false,
});

const props = withDefaults(
  defineProps<{
    side?: string;
    variant?: string;
    collapsible?: string;
    class?: ClassValue | undefined;
  }>(),
  {
    side: "left",
    variant: "sidebar",
    collapsible: "offcanvas",
    class: undefined,
  }
);

const { isMobile, state, openMobile, setOpenMobile } = useSidebar();
const { t } = useI18n();
let previousFocus: HTMLElement | null = null;
watch(openMobile, (isOpen) => {
  if (isOpen && document.activeElement instanceof HTMLElement) {
    previousFocus = document.activeElement;
  }
});

function restoreFocus() {
  previousFocus?.focus({ preventScroll: true });
  previousFocus = null;
}
</script>

<template>
  <div
    v-if="collapsible === 'none'"
    data-slot="sidebar"
    :class="cn('bg-sidebar text-sidebar-foreground flex h-full w-(--sidebar-width) flex-col', props.class)"
    v-bind="$attrs"
  >
    <slot />
  </div>

  <Sheet v-else-if="isMobile" :open="openMobile" v-bind="$attrs" @update:open="setOpenMobile">
    <SheetContent
      data-sidebar="sidebar"
      data-slot="sidebar"
      data-mobile="true"
      :side="side"
      class="bg-sidebar text-sidebar-foreground w-(--sidebar-width) max-w-[90vw] p-0 [&>button]:hidden"
      :aria-describedby="undefined"
      :style="{
        '--sidebar-width': SIDEBAR_WIDTH_MOBILE,
      }"
      @close-auto-focus.prevent="restoreFocus"
    >
      <SheetHeader class="sr-only">
        <SheetTitle>{{ t("view.settings.interface.navigation.header") }}</SheetTitle>
      </SheetHeader>
      <div class="flex h-full w-full flex-col">
        <slot />
      </div>
    </SheetContent>
  </Sheet>

  <div
    v-else
    class="group peer text-sidebar-foreground hidden md:block"
    data-slot="sidebar"
    :data-state="state"
    :data-collapsible="state === 'collapsed' ? collapsible : ''"
    :data-variant="variant"
    :data-side="side"
  >
    <div
      :class="
        cn(
          'relative w-(--sidebar-width) bg-transparent',
          'group-data-[collapsible=offcanvas]:w-0',
          'group-data-[side=right]:rotate-180',
          variant === 'floating' || variant === 'inset'
            ? 'group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4)))]'
            : 'group-data-[collapsible=icon]:w-(--sidebar-width-icon)'
        )
      "
    />
    <div
      :class="
        cn(
          'absolute inset-y-0 z-10 hidden w-(--sidebar-width) md:flex',
          side === 'left'
            ? 'left-0 group-data-[collapsible=offcanvas]:left-[calc(var(--sidebar-width)*-1)]'
            : 'right-0 group-data-[collapsible=offcanvas]:right-[calc(var(--sidebar-width)*-1)]',

          variant === 'floating' || variant === 'inset'
            ? 'p-2 group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4))+2px)]'
            : 'group-data-[collapsible=icon]:w-(--sidebar-width-icon)',
          props.class
        )
      "
      v-bind="$attrs"
    >
      <div
        data-sidebar="sidebar"
        class="bg-sidebar group-data-[variant=floating]:border-sidebar-border flex h-full w-full flex-col group-data-[variant=floating]:rounded-lg group-data-[variant=floating]:border group-data-[variant=floating]:shadow-sm"
      >
        <slot />
      </div>
    </div>
  </div>
</template>
