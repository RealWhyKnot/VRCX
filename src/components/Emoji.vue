<template>
  <div ref="containerRef" class="relative overflow-hidden" :style="sizeStyle">
    <div
      v-if="image.frames"
      class="avatar absolute top-0 left-0"
      :style="generateEmojiStyle(imageUrl, image.framesOverTime ?? 0, image.frames, image.loopStyle, effectiveSize)"
    ></div>
    <Avatar v-else class="rounded w-full h-full">
      <AvatarImage :src="imageUrl" class="object-cover" />
      <AvatarFallback class="rounded">
        <Image class="size-4 text-muted-foreground" />
      </AvatarFallback>
    </Avatar>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useResizeObserver } from "@vueuse/core";
import { Image } from "lucide-vue-next";

import Avatar from "./ui/avatar/Avatar.vue";
import AvatarFallback from "./ui/avatar/AvatarFallback.vue";
import AvatarImage from "./ui/avatar/AvatarImage.vue";
import { extractFileId } from "../shared/utils/file-utils";
import { generateEmojiStyle } from "../shared/utils/gallery";
import { useGalleryStore } from "../stores/gallery";
import type { GalleryFile } from "../stores/gallery-types";
import { logFailure } from "../stores/log-failure";

defineOptions({ name: "EmojiImage" });

const { getCachedEmoji } = useGalleryStore();
const { emojiTable } = useGalleryStore();

const props = withDefaults(
  defineProps<{
    imageUrl?: string;
    size?: number;
  }>(),
  {
    imageUrl: "",
    size: 0,
  }
);

const containerRef = ref<HTMLDivElement | null>(null);
const observedWidth = ref(0);
const observeTarget = computed(() => (props.size > 0 ? null : containerRef.value));

useResizeObserver(observeTarget, (entries) => {
  const entry = entries[0];
  if (entry) {
    observedWidth.value = entry.contentRect.width;
  }
});

const effectiveSize = computed(() => {
  if (props.size > 0) {
    return props.size;
  }
  return observedWidth.value;
});

const sizeStyle = computed(() => {
  if (props.size > 0) {
    return { width: `${props.size}px`, height: `${props.size}px` };
  }
  return {};
});

const image = ref<Partial<GalleryFile>>({
  versions: [],
});

async function update() {
  const fileId = extractFileId(props.imageUrl);
  for (const emoji of emojiTable) {
    if (emoji.id === fileId) {
      image.value = emoji;
      return;
    }
  }
  if (!fileId) return;
  image.value = await getCachedEmoji(fileId);
}

watch(() => props.imageUrl, update);

onMounted(() => {
  void update().catch(logFailure("Failed to load emoji:"));
});
</script>
