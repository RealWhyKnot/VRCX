<template>
  <div class="mb-2 flex min-w-0 flex-wrap items-center gap-2">
    <div v-if="$slots['leading']" class="flex flex-none items-center gap-2">
      <slot name="leading"></slot>
    </div>
    <slot name="filters"></slot>
    <slot name="search">
      <InputGroupField
        v-if="searchPlaceholder !== undefined"
        v-model="search"
        class="min-w-0 flex-[0.4]"
        :placeholder="searchPlaceholder"
        clearable
        @keyup.enter="emit('commitSearch')"
        @change="emit('commitSearch')"
      />
    </slot>
    <div v-if="$slots['actions']" class="flex flex-none items-center gap-1">
      <slot name="actions"></slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import InputGroupField from "../input-group/InputGroupField.vue";

defineProps<{
  searchPlaceholder?: string;
}>();

const search = defineModel<string>("search", { default: "" });

const emit = defineEmits<{ commitSearch: [] }>();
</script>
