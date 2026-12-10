<template>
  <ToggleGroup type="single" variant="outline" size="sm" :model-value="modelValue" class="shrink-0" data-testid="source-toggle" @update:model-value="pick">
    <ToggleGroupItem
      v-for="entry in INSTANCE_BROWSER_VIEWS"
      :key="entry"
      :value="entry"
      class="transition-[color,background-color,box-shadow] duration-150 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary/90 data-[state=on]:hover:text-primary-foreground"
      :data-testid="`source-${entry}`"
    >
      {{ t(`view.tools.instance_browser.source_${entry}`) }}
    </ToggleGroupItem>
  </ToggleGroup>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";

import ToggleGroup from "@/components/ui/toggle-group/ToggleGroup.vue";
import ToggleGroupItem from "@/components/ui/toggle-group/ToggleGroupItem.vue";
import { INSTANCE_BROWSER_VIEWS, type InstanceBrowserView } from "../composables/use-instance-browser";

defineProps<{ modelValue: InstanceBrowserView }>();
const emit = defineEmits<{ "update:modelValue": [view: InstanceBrowserView] }>();

const { t } = useI18n();

function pick(value: unknown) {
  const picked = INSTANCE_BROWSER_VIEWS.find((entry) => entry === value);
  if (picked) {
    emit("update:modelValue", picked);
  }
}
</script>
