<template>
  <div v-if="editing" class="flex h-6 items-center gap-1 px-2" @focusout="commit" @keydown.enter.prevent="submit" @keydown.esc.prevent.stop="cancel">
    <span>{{ t("status_bar.zoom") }}</span>
    <NumberField v-model="draft" :step="1" :format-options="{ maximumFractionDigits: 0 }" class="w-24">
      <NumberFieldContent>
        <NumberFieldDecrement class="p-1" />
        <NumberFieldInput ref="input" class="h-6 px-6 text-xs tabular-nums" :aria-label="t('status_bar.zoom')" />
        <NumberFieldIncrement class="p-1" />
      </NumberFieldContent>
    </NumberField>
  </div>
  <TooltipWrapper v-else :content="t('status_bar.zoom_tooltip')" side="top">
    <button
      ref="trigger"
      type="button"
      class="flex items-center gap-1 h-6 px-2 whitespace-nowrap tabular-nums"
      @click="edit"
      @blur="cancelPendingEdit"
      @keydown.esc="cancelPendingEdit"
    >
      {{ t("status_bar.zoom") }} {{ zoomLevel }}%
    </button>
  </TooltipWrapper>
</template>

<script setup lang="ts">
import { nextTick, ref } from "vue";
import { useZoom } from "@/composables/use-zoom";
import { useI18n } from "vue-i18n";
import NumberField from "@/components/ui/number-field/NumberField.vue";
import NumberFieldContent from "@/components/ui/number-field/NumberFieldContent.vue";
import NumberFieldDecrement from "@/components/ui/number-field/NumberFieldDecrement.vue";
import NumberFieldIncrement from "@/components/ui/number-field/NumberFieldIncrement.vue";
import NumberFieldInput from "@/components/ui/number-field/NumberFieldInput.vue";
import TooltipWrapper from "@/components/ui/tooltip/TooltipWrapper.vue";
import { logFailure } from "@/stores/log-failure";

const { t } = useI18n();
const trigger = ref<HTMLButtonElement | null>(null);
const input = ref<{ $el: HTMLInputElement } | null>(null);
const editing = ref(false);
const { zoomLevel, setZoomLevel, refreshZoom } = useZoom();
const draft = ref(100);
const readFailure = logFailure("Reading the zoom level failed:");

let editRequest = 0;
function cancelPendingEdit() {
  editRequest++;
}

async function edit() {
  const request = ++editRequest;
  const button = trigger.value;
  await refreshZoom().catch(readFailure);
  if (request !== editRequest || !button || document.activeElement !== button || editing.value) {
    return;
  }
  draft.value = zoomLevel.value;
  editing.value = true;
  await nextTick();
  input.value?.$el.focus();
  input.value?.$el.select();
}

async function cancel() {
  editing.value = false;
  await nextTick();
  trigger.value?.focus();
}

async function submit(event: KeyboardEvent) {
  if (event.isComposing) return;
  input.value?.$el.blur();
  await nextTick();
  trigger.value?.focus();
}

async function commit(event: FocusEvent) {
  if (event.currentTarget instanceof HTMLElement && event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
  if (!editing.value) {
    return;
  }
  editing.value = false;
  await nextTick();
  setZoomLevel(draft.value);
}
</script>
