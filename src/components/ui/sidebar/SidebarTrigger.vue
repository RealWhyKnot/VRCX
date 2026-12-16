<script setup lang="ts">
import type { ClassValue } from "clsx";
import Button from "@/components/ui/button/Button.vue";
import { useI18n } from "vue-i18n";
import { PanelLeft } from "lucide-vue-next";

import { useSidebar } from "./utils";

const props = withDefaults(
  defineProps<{
    class?: ClassValue | undefined;
  }>(),
  {
    class: undefined,
  }
);

const { toggleSidebar, openMobile, isMobile, open } = useSidebar();
const { t } = useI18n();
</script>

<template>
  <Button
    data-sidebar="trigger"
    data-slot="sidebar-trigger"
    type="button"
    variant="ghost"
    size="icon-sm"
    :aria-expanded="isMobile ? openMobile : open"
    :aria-label="t(isMobile ? 'nav_tooltip.expand_menu' : 'accessibility.toggle_sidebar')"
    :class="props.class"
    @click="toggleSidebar"
  >
    <PanelLeft />
  </Button>
</template>
