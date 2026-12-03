<template>
  <TooltipWrapper side="bottom" :content="t('view.feed.favorites_only_tooltip')">
    <div>
      <Toggle
        variant="outline"
        size="sm"
        :model-value="isActive"
        :aria-label="t('view.feed.favorites_only_tooltip')"
        @update:model-value="emit('update', $event)"
      >
        <Star :fill="isActive ? 'currentColor' : 'none'" />
      </Toggle>
    </div>
  </TooltipWrapper>
</template>

<script setup lang="ts">
import { Star } from "lucide-vue-next";
import { useI18n } from "vue-i18n";

import Toggle from "../toggle/Toggle.vue";
import TooltipWrapper from "../tooltip/TooltipWrapper.vue";

defineProps<{
  isActive: boolean;
}>();

const emit = defineEmits<{ update: [isActive: boolean] }>();

const { t } = useI18n();
</script>
