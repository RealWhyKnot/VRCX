<template>
  <Button type="button" variant="ghost" size="sm" role="checkbox" :aria-checked="value" :aria-label="label" class="max-w-full" @click="value = !value">
    <SquareCheck v-if="value" />
    <Square v-else />
    <span class="truncate" :title="label">{{ label }}</span>
  </Button>
</template>

<script setup lang="ts">
import { Square, SquareCheck } from "lucide-vue-next";
import Button from "@/components/ui/button/Button.vue";

defineProps<{ label: string }>();
const value = defineModel<boolean>({ required: true });
</script>
