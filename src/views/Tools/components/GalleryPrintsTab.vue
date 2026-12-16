<template>
  <div @dragover.prevent @drop.prevent="handleDropPrint">
    <input id="PrintUploadButton" type="file" accept="image/*" class="hidden" @change="onFileChangePrint" />
    <GalleryUploadGrid
      :card-min="200"
      :is-uploading="isUploading"
      :is-refreshing="galleryStore.galleryDialogPrintsLoading"
      @refresh="galleryStore.refreshPrintTable"
      @upload="displayPrintUpload"
    >
      <template #controls>
        <InputGroupTextareaField
          v-model="printUploadNote"
          :rows="1"
          :maxlength="32"
          class="min-w-0"
          :placeholder="t('dialog.gallery_icons.note')"
          input-class="h-8 resize-none min-h-0 py-1"
        />
        <GalleryOption v-model="printCropBorder" class="justify-self-start" :label="t('dialog.gallery_icons.crop_print_border')" />
      </template>
      <Item v-for="(image, index) in printTable" :key="image.id" variant="outline" size="sm" class="p-0 x-hover-card hover:bg-accent hover:shadow-sm" as-child>
        <div class="overflow-hidden">
          <GalleryCardMedia
            :src="image.files.image"
            :name="image.note"
            :index="index"
            :file-name="() => getPrintFileName(image)"
            :remove="() => deletePrint(image.id)"
          >
            <template #preview>
              <img :src="image.files.image" alt="" loading="lazy" class="aspect-[16/9] w-full rounded-t-md object-cover" />
            </template>
            <ItemContent class="min-w-0 px-2.5 pt-1.5 pb-0">
              <ItemTitle v-if="image.note" class="truncate text-sm" :title="image.note">
                {{ image.note }}
              </ItemTitle>
              <ItemDescription class="text-xs truncate">
                <Location v-if="image.worldId" has-full-text-tooltip :location="image.worldId" :hint="image.worldName" />
                <span v-else>&nbsp;</span>
              </ItemDescription>
              <ItemDescription class="text-xs truncate font-mono">
                <DisplayName v-if="image.authorId" :userid="image.authorId" :hint="image.authorName" />
                <span v-else>&nbsp;</span>
              </ItemDescription>
              <ItemDescription v-if="image.createdAt" class="text-[11px] truncate font-mono">
                {{ formatDateFilter(image.createdAt, "long") }}
              </ItemDescription>
            </ItemContent>
            <template #actions="{ label }">
              <Button
                size="icon-sm"
                variant="ghost"
                class="rounded-full ml-auto"
                :aria-label="t('dialog.gallery_icons.favorite_print', { label })"
                :aria-pressed="favoritePrintIds.has(image.id)"
                @click="toggleFavoritePrint(image.id)"
              >
                <Star :class="favoritePrintIds.has(image.id) ? 'text-yellow-500 fill-yellow-500' : 'hover:text-yellow-500'" />
              </Button>
            </template>
          </GalleryCardMedia>
        </div>
      </Item>
    </GalleryUploadGrid>
  </div>
</template>

<script setup lang="ts">
import { Star } from "lucide-vue-next";
import { useI18n } from "vue-i18n";
import Location from "@/components/Location.vue";
import Button from "@/components/ui/button/Button.vue";
import GalleryOption from "./GalleryOption.vue";
import GalleryUploadGrid from "./GalleryUploadGrid.vue";
import InputGroupTextareaField from "@/components/ui/input-group/InputGroupTextareaField.vue";
import Item from "@/components/ui/item/Item.vue";
import ItemContent from "@/components/ui/item/ItemContent.vue";
import ItemDescription from "@/components/ui/item/ItemDescription.vue";
import ItemTitle from "@/components/ui/item/ItemTitle.vue";
import { formatDateFilter } from "../../../coordinators/date-coordinator";
import { getPrintFileName } from "../../../shared/utils/gallery";
import { useGalleryStore } from "../../../stores/gallery";
import { useGalleryPrints } from "../composables/use-gallery-prints";
import type { GalleryUpload } from "../composables/use-gallery-upload";
import GalleryCardMedia from "./GalleryCardMedia.vue";

const props = defineProps<{
  uploads: GalleryUpload;
}>();

const { t } = useI18n();
const galleryStore = useGalleryStore();
const { isUploading } = props.uploads;

const {
  printUploadNote,
  printCropBorder,
  printTable,
  favoritePrintIds,
  onFileChangePrint,
  displayPrintUpload,
  deletePrint,
  toggleFavoritePrint,
  handleDropPrint,
} = useGalleryPrints(props.uploads);
</script>
