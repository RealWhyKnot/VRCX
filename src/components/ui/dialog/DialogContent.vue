<script setup lang="ts">
import type { PrimitiveProps } from "reka-ui";
import type { ClassValue } from "clsx";
import { DialogClose, DialogContent, DialogDescription, DialogPortal, useForwardPropsEmits, VisuallyHidden } from "reka-ui";
import type { DialogContentEmits } from "reka-ui";
import { inject, onBeforeUnmount, ref, watch } from "vue";
import { X } from "lucide-vue-next";
import { acquireModalPortalLayer } from "@/lib/modal-portal-layers";
import { cn } from "@/lib/utils";
import { reactiveOmit } from "@vueuse/core";

import { DIALOG_OPEN_INJECTION_KEY } from "./context";

import DialogOverlay from "./DialogOverlay.vue";

defineOptions({
  inheritAttrs: false,
});

const props = withDefaults(
  defineProps<{
    forceMount?: boolean;
    disableOutsidePointerEvents?: boolean;
    asChild?: boolean;
    as?: PrimitiveProps["as"] | undefined;
    class?: ClassValue | undefined;
    showCloseButton?: boolean;
  }>(),
  {
    as: undefined,
    class: undefined,
    showCloseButton: true,
  }
);
const emits = defineEmits<DialogContentEmits>();

const delegatedProps: Record<string, unknown> = reactiveOmit(props, "class");

const forwarded = useForwardPropsEmits(delegatedProps, emits);

const injectedOpen = inject(DIALOG_OPEN_INJECTION_KEY, null);
const open = injectedOpen ?? ref(true);

const portalLayer = acquireModalPortalLayer();
const portalTo = portalLayer.element;

watch(
  open,
  (isOpen) => {
    if (isOpen) {
      portalLayer.bringToFront();
    }
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  portalLayer.release();
});
</script>

<template>
  <DialogPortal v-bind="portalTo ? { to: portalTo } : {}">
    <DialogOverlay />
    <DialogContent
      data-slot="dialog-content"
      v-bind="{ ...$attrs, ...forwarded }"
      :class="
        cn(
          'bg-background data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 fixed top-[50%] left-[50%] z-50 grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-lg border p-6 shadow-lg transition-[opacity,transform] duration-200 sm:max-w-lg',
          'max-h-[85vh] overflow-y-auto scrollbar-hidden',
          props.class
        )
      "
    >
      <slot />

      <VisuallyHidden as-child>
        <DialogDescription />
      </VisuallyHidden>

      <DialogClose
        v-if="showCloseButton"
        data-slot="dialog-close"
        class="ring-offset-background focus:ring-ring data-[state=open]:bg-accent data-[state=open]:text-muted-foreground absolute top-4 right-4 inline-flex size-6 items-center justify-center rounded-xs opacity-70 transition-opacity hover:opacity-100 focus:ring-2 focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 cursor-pointer"
      >
        <X />
        <span class="sr-only">Close</span>
      </DialogClose>
    </DialogContent>
  </DialogPortal>
</template>
