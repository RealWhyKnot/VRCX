<template>
  <span>{{ text }}</span>
</template>

<script setup lang="ts">
import { computed } from "vue";

import { useSharedClock } from "../composables/use-shared-clock";
import { timeToText } from "../shared/utils/base/format";

const props = withDefaults(defineProps<{ datetime?: string; hours?: number }>(), {
  datetime: "",
  hours: 1,
});

const now = useSharedClock(5000);
const text = computed(() => {
  const epoch = new Date(props.datetime).getTime() + 1000 * 60 * 60 * props.hours - now.value;
  return epoch >= 0 ? timeToText(epoch) : "-";
});
</script>
