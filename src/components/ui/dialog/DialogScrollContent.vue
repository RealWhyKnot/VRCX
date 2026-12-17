<script setup lang="ts">
import type { PrimitiveProps } from "reka-ui";
import type { ClassValue } from "clsx";
import { DialogClose, DialogContent, DialogDescription, DialogOverlay, DialogPortal, useForwardPropsEmits, VisuallyHidden } from "reka-ui";
import type { DialogContentEmits } from "reka-ui";
import { inject, onBeforeUnmount, ref, watch } from "vue";
import { X } from "lucide-vue-next";
import { acquireModalPortalLayer } from "@/lib/modal-portal-layers";
import { cn } from "@/lib/utils";
import { reactiveOmit } from "@vueuse/core";

import { DIALOG_OPEN_INJECTION_KEY } from "./context";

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
  }>(),
  {
    as: undefined,
    class: undefined,
  }
);
const emits = defineEmits<DialogContentEmits>();

const delegatedProps: Record<string, unknown> = reactiveOmit(props, "class");

function handlePointerDownOutside(event: CustomEvent<{ originalEvent: PointerEvent }>) {
  const originalEvent = event.detail.originalEvent;
  const target = originalEvent.target;
  if (!(target instanceof HTMLElement)) return;
  if (originalEvent.offsetX > target.clientWidth || originalEvent.offsetY > target.clientHeight) {
    event.preventDefault();
  }
}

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
    <DialogOverlay
      class="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
    >
      <DialogContent
        :class="
          cn(
            'relative z-50 grid w-full max-w-lg my-8 gap-4 border border-border bg-background p-6 shadow-lg transition-[opacity,transform] duration-200 sm:rounded-lg md:w-full',
            props.class
          )
        "
        v-bind="{ ...$attrs, ...forwarded }"
        @pointer-down-outside="handlePointerDownOutside"
      >
        <slot />

        <VisuallyHidden as-child>
          <DialogDescription />
        </VisuallyHidden>

        <DialogClose class="absolute top-4 right-4 p-0.5 transition-colors rounded-md hover:bg-secondary">
          <X class="w-4 h-4" />
          <span class="sr-only">Close</span>
        </DialogClose>
      </DialogContent>
    </DialogOverlay>
  </DialogPortal>
</template>
