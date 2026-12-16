<template>
  <ItemHeader>
    <Button
      type="button"
      variant="ghost"
      class="h-auto w-full rounded-none p-0 focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-ring"
      :disabled="!src"
      :aria-label="`${t('common.actions.open')} ${label}`"
      @click="openFullscreen(src, fileName?.())"
    >
      <slot name="preview" />
    </Button>
  </ItemHeader>
  <slot />
  <ItemFooter v-if="remove || $slots['actions']" class="p-2 gap-1">
    <Button
      v-if="remove"
      size="icon-sm"
      variant="ghost"
      class="rounded-full text-destructive"
      :aria-label="`${t('common.actions.delete')} ${label}`"
      @click="remove()"
    >
      <Trash2 />
    </Button>
    <slot name="actions" :label="label" />
  </ItemFooter>
</template>

<script setup lang="ts">
import { Trash2 } from "lucide-vue-next";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import Button from "@/components/ui/button/Button.vue";
import ItemFooter from "@/components/ui/item/ItemFooter.vue";
import ItemHeader from "@/components/ui/item/ItemHeader.vue";
import { openFullscreen } from "../composables/gallery-file-actions";

const props = defineProps<{
  src: string | undefined;
  name: string | null | undefined;
  index: number;
  fileName?: () => string;
  remove?: () => void;
}>();

const { t } = useI18n();
const label = computed(() => [props.index + 1, props.name?.trim()].filter(Boolean).join(" "));
</script>
