<template>
  <Dialog :open="gallerySelectDialog.visible" @update:open="setDialogOpen">
    <DialogContent class="x-dialog flex min-h-0 flex-col gap-3 overflow-hidden p-4 sm:max-w-3xl sm:p-6">
      <DialogHeader class="min-w-0 max-sm:pl-10">
        <DialogTitle>{{ t("dialog.gallery_select.header") }}</DialogTitle>
      </DialogHeader>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-sm">
          {{ isIconPicker ? t("dialog.gallery_icons.icons") : t("dialog.gallery_select.gallery") }}
          <span class="ml-1 text-xs text-muted-foreground tabular-nums">{{ imageTable.length }}/{{ imageLimit }}</span>
        </span>
        <input ref="fileInput" type="file" accept="image/*" class="hidden" @change="onFileChangeGallery" />
        <ButtonGroup class="max-w-full [&>button]:min-w-0 [&>button]:px-2">
          <Button variant="outline" size="sm" @click="selectImageGallerySelect('', '')">
            <X />
            <span class="truncate">{{ t("dialog.gallery_select.none") }}</span>
          </Button>
          <Button variant="outline" size="sm" :disabled="isRefreshing" :aria-busy="isRefreshing" @click="refreshTable">
            <RefreshCw />
            <span class="truncate">{{ t("dialog.gallery_select.refresh") }}</span>
          </Button>
          <Button variant="outline" size="sm" :disabled="!isLocalUserVrcPlusSupporter || isUploading" :aria-busy="isUploading" @click="displayGalleryUpload">
            <Upload />
            <span class="truncate">{{ t("dialog.gallery_select.upload") }}</span>
          </Button>
        </ButtonGroup>
      </div>
      <div v-if="choices.length" class="grid min-h-0 grid-cols-[repeat(auto-fill,minmax(min(100%,8rem),1fr))] gap-3 overflow-y-auto">
        <Button
          v-for="(image, index) in choices"
          :key="image.id"
          type="button"
          variant="ghost"
          class="h-auto w-full overflow-hidden rounded-md border p-0 focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-foreground"
          :aria-label="[t('dialog.gallery_select.header'), index + 1, image.name].filter(Boolean).join(' ')"
          @click="selectImageGallerySelect(image.url, image.id, image.version)"
        >
          <img :src="image.url" alt="" loading="lazy" class="w-full object-cover" :class="isIconPicker ? 'aspect-square' : 'aspect-[4/3]'" />
        </Button>
      </div>
      <div v-else class="flex min-h-24 items-center justify-center text-sm text-muted-foreground">
        <Spinner v-if="isRefreshing || isUploading" />
        <span v-else>{{ t("common.no_data") }}</span>
      </div>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import Dialog from "@/components/ui/dialog/Dialog.vue";
import DialogContent from "@/components/ui/dialog/DialogContent.vue";
import DialogHeader from "@/components/ui/dialog/DialogHeader.vue";
import DialogTitle from "@/components/ui/dialog/DialogTitle.vue";
import { RefreshCw, Upload, X } from "lucide-vue-next";
import Button from "@/components/ui/button/Button.vue";
import ButtonGroup from "@/components/ui/button-group/ButtonGroup.vue";
import { storeToRefs } from "pinia";
import { toast } from "vue-sonner";
import { useI18n } from "vue-i18n";

import { useAuthStore } from "../../../stores/auth";
import { useGalleryStore } from "../../../stores/gallery";
import { useUserStore } from "../../../stores/user";
import { vrcPlusIconRequest } from "../../../api/vrc-plus-icon";
import { vrcPlusImageRequest } from "../../../api/vrc-plus-image";
import { computed, ref, watch } from "vue";
import { addGalleryUpload, latestGalleryVersion } from "../../../stores/gallery-items";
import { readFileAsBase64, withUploadTimeout } from "../../../shared/utils/image-upload";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import type { GallerySelectDialogState, GallerySelectionPayload } from "./group-dialog-types";

const { t } = useI18n();

const gallery = useGalleryStore();
const { isLocalUserVrcPlusSupporter, currentUser } = storeToRefs(useUserStore());
const { cachedPermissions } = storeToRefs(useAuthStore());

const props = defineProps<{
  gallerySelectDialog: GallerySelectDialogState;
}>();
const emit = defineEmits<{
  "select-image": [payload: GallerySelectionPayload];
}>();

watch(
  () => props.gallerySelectDialog.visible,
  (isVisible) => {
    if (isVisible) {
      refreshTable();
    }
  }
);

const isIconPicker = computed(() => props.gallerySelectDialog.isIconGallerySelectDialog);
const imageTable = computed(() => (isIconPicker.value ? gallery.VRCPlusIconsTable : gallery.galleryTable));
const imageLimit = computed(() => (isIconPicker.value ? cachedPermissions.value.maxUserIcons : cachedPermissions.value.maxUserGallery));
const isRefreshing = computed(() => (isIconPicker.value ? gallery.galleryDialogIconsLoading : gallery.galleryDialogGalleryLoading));
const choices = computed(() =>
  imageTable.value.flatMap((image) => {
    const version = latestGalleryVersion(image);
    const url = version?.file?.url;
    return url ? [{ id: image.id, name: image.name, url, version: version.version }] : [];
  })
);

function refreshTable() {
  if (isIconPicker.value) gallery.refreshVRCPlusIconsTable();
  else gallery.refreshGalleryTable();
}

function setDialogOpen(isOpen: boolean) {
  const D = props.gallerySelectDialog;
  D.visible = isOpen;
}

function selectImageGallerySelect(imageUrl: string, fileId: string, fileVersion?: number) {
  const D = props.gallerySelectDialog;
  D.selectedFileId = fileId;
  D.selectedImageUrl = imageUrl;
  D.selectedFileVersion = fileVersion;
  emit("select-image", { imageUrl, fileId, fileVersion });
  D.visible = false;
}

const fileInput = ref<HTMLInputElement | null>(null);
const isUploading = ref(false);

function displayGalleryUpload() {
  fileInput.value?.click();
}

async function onFileChangeGallery(e: Event) {
  const input = e.target;
  if (!(input instanceof HTMLInputElement)) return;
  const file = input.files?.[0];
  input.value = "";
  if (!file || isUploading.value || !isLocalUserVrcPlusSupporter.value) return;
  if (file.size >= 100_000_000) {
    toast.error(t("message.file.too_large"));
    return;
  }
  if (!file.type.startsWith("image/") || !file.size) {
    toast.error(t("message.file.not_image"));
    return;
  }

  const isIcon = isIconPicker.value;
  const owner = currentUser.value.id;
  const items = imageTable.value;
  isUploading.value = true;
  try {
    const body = await withUploadTimeout(readFileAsBase64(file));
    if (owner !== currentUser.value.id) return;
    const upload = isIcon ? vrcPlusIconRequest.uploadVRCPlusIcon(body) : vrcPlusImageRequest.uploadGalleryImage(body);
    await withUploadTimeout(addGalleryUpload(items, upload));
    toast.success(t("message.gallery.uploaded"));
  } catch (error) {
    console.error("Gallery upload failed:", error);
    toast.error(t("message.upload.error"));
  } finally {
    isUploading.value = false;
  }
}
</script>
