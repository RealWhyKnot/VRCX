<template>
  <span>{{ text }}</span>
</template>
<script setup lang="ts">
import { computed } from "vue";

import { useSharedClock } from "../composables/use-shared-clock";
import { timeToText } from "../shared/utils/base/format";

defineOptions({ name: "TimerText" });

const props = withDefaults(defineProps<{ epoch?: number | undefined }>(), { epoch: undefined });

const now = useSharedClock(15000);
const text = computed(() => {
  return props.epoch ? timeToText(now.value - props.epoch) : "-";
});
</script>
