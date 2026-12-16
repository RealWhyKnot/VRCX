<template>
  <div @dragover.prevent @drop.prevent="handleDropEmoji">
    <input id="EmojiUploadButton" type="file" accept="image/*" class="hidden" @change="onFileChangeEmoji" />
    <GalleryUploadGrid
      :is-uploading="isUploading"
      :is-refreshing="galleryStore.galleryDialogEmojisLoading"
      @refresh="galleryStore.refreshEmojiTable"
      @upload="displayEmojiUpload"
    >
      <template #controls>
        <div class="min-w-0">
          <VirtualCombobox
            v-model="emojiAnimationStyle"
            size="sm"
            :aria-label="t('dialog.gallery_icons.emoji_animation_styles')"
            :groups="emojiStylePickerGroups"
            :placeholder="t('dialog.gallery_icons.emoji_animation_styles')"
            :search-placeholder="t('dialog.gallery_icons.emoji_animation_styles')"
            :clearable="false"
            :close-on-select="true"
          >
            <template #item="{ item, selected }">
              <div class="flex w-full items-center gap-2">
                <div class="h-10 w-10 shrink-0 overflow-hidden rounded-sm bg-black/5">
                  <img class="h-full w-full object-cover" :src="emojiStyleImageUrl(item.value)" loading="lazy" />
                </div>
                <span class="truncate text-sm" v-text="item.label"></span>
                <span v-if="selected" class="ml-auto opacity-70">✓</span>
              </div>
            </template>
          </VirtualCombobox>
        </div>
        <GalleryOption v-model="emojiAnimType" class="justify-self-start" :label="t('dialog.gallery_icons.emoji_animation_type')" />
        <div v-if="emojiAnimType" class="col-span-full flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" @click="openExternalLink('https://vrcemoji.com')">
            {{ t("dialog.gallery_icons.create_animated_emoji") }}
          </Button>
          <div class="flex items-center gap-2">
            <span class="text-sm">{{ t("dialog.gallery_icons.emoji_animation_fps") }}</span>
            <NumberField v-model="emojiAnimFps" :min="1" :max="64" :step="1" :format-options="{ maximumFractionDigits: 0 }" class="w-28">
              <NumberFieldContent>
                <NumberFieldDecrement class="p-2" />
                <NumberFieldInput class="h-8 focus-visible:ring-2" :aria-label="t('dialog.gallery_icons.emoji_animation_fps')" />
                <NumberFieldIncrement class="p-2" />
              </NumberFieldContent>
            </NumberField>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-sm">{{ t("dialog.gallery_icons.emoji_animation_frame_count") }}</span>
            <NumberField v-model="emojiAnimFrameCount" :min="2" :max="64" :step="1" :format-options="{ maximumFractionDigits: 0 }" class="w-28">
              <NumberFieldContent>
                <NumberFieldDecrement class="p-2" />
                <NumberFieldInput class="h-8 focus-visible:ring-2" :aria-label="t('dialog.gallery_icons.emoji_animation_frame_count')" />
                <NumberFieldIncrement class="p-2" />
              </NumberFieldContent>
            </NumberField>
          </div>
          <GalleryOption v-model="emojiAnimLoopPingPong" :label="t('dialog.gallery_icons.emoji_loop_pingpong')" />
        </div>
        <span v-if="emojiAnimType" class="col-span-full text-sm text-muted-foreground">{{ t("dialog.gallery_icons.flipbook_info") }}</span>
      </template>
      <Item v-for="(image, index) in emojiTable" :key="image.id" variant="outline" size="sm" class="p-0 x-hover-card hover:bg-accent hover:shadow-sm" as-child>
        <div v-if="latestFileUrl(image)" class="overflow-hidden">
          <GalleryCardMedia
            :src="latestFileUrl(image)"
            :name="image.name"
            :index="index"
            :file-name="() => emojiFileName(image)"
            :remove="() => deleteEmoji(image.id)"
          >
            <template #preview>
              <Emoji :image-url="latestFileUrl(image)" class="aspect-square w-full rounded-t-md" />
            </template>
            <template #caption>
              <ItemDescription class="flex min-w-0 flex-1 flex-wrap items-center gap-x-1 gap-y-0.5 text-xs wrap-anywhere">
                <RefreshCw v-if="image.loopStyle === 'pingpong'" class="size-3" role="img" :aria-label="t('dialog.gallery_icons.emoji_loop_pingpong')" />
                <span>{{ image.animationStyle }}</span>
                <span v-if="image.framesOverTime" class="whitespace-nowrap">{{ image.framesOverTime }} fps</span>
                <span v-if="image.frames" class="whitespace-nowrap">{{ image.frames }} frames</span>
              </ItemDescription>
            </template>
          </GalleryCardMedia>
        </div>
      </Item>
    </GalleryUploadGrid>
  </div>
</template>

<script setup lang="ts">
import { RefreshCw } from "lucide-vue-next";
import { useI18n } from "vue-i18n";
import Button from "@/components/ui/button/Button.vue";
import GalleryOption from "./GalleryOption.vue";
import GalleryUploadGrid from "./GalleryUploadGrid.vue";
import Item from "@/components/ui/item/Item.vue";
import ItemDescription from "@/components/ui/item/ItemDescription.vue";
import NumberField from "@/components/ui/number-field/NumberField.vue";
import NumberFieldContent from "@/components/ui/number-field/NumberFieldContent.vue";
import NumberFieldDecrement from "@/components/ui/number-field/NumberFieldDecrement.vue";
import NumberFieldIncrement from "@/components/ui/number-field/NumberFieldIncrement.vue";
import NumberFieldInput from "@/components/ui/number-field/NumberFieldInput.vue";
import VirtualCombobox from "@/components/ui/virtual-combobox/VirtualCombobox.vue";
import Emoji from "../../../components/Emoji.vue";
import { openExternalLink } from "../../../shared/utils/app-actions";
import { useGalleryStore } from "../../../stores/gallery";
import { latestFileUrl } from "../composables/gallery-file-actions";
import { useGalleryEmoji } from "../composables/use-gallery-emoji";
import type { GalleryUpload } from "../composables/use-gallery-upload";
import GalleryCardMedia from "./GalleryCardMedia.vue";

const props = defineProps<{
  uploads: GalleryUpload;
}>();

const { t } = useI18n();
const galleryStore = useGalleryStore();
const { isUploading } = props.uploads;

const {
  emojiTable,
  emojiAnimFps,
  emojiAnimFrameCount,
  emojiAnimType,
  emojiAnimationStyle,
  emojiAnimLoopPingPong,
  emojiStyleImageUrl,
  emojiStylePickerGroups,
  emojiFileName,
  onFileChangeEmoji,
  displayEmojiUpload,
  deleteEmoji,
  handleDropEmoji,
} = useGalleryEmoji(props.uploads);
</script>
