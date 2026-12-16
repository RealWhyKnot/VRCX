<template>
  <div class="gallery-page x-container @container">
    <div class="flex flex-wrap items-center gap-2">
      <Button variant="ghost" size="sm" @click="goBack">
        <ArrowLeft />
        {{ t("nav_tooltip.tools") }}
      </Button>
      <h1 class="header min-w-0 truncate @max-[21.5rem]:not-last:sr-only" :title="t('dialog.gallery_icons.header')">
        {{ t("dialog.avatar.info.gallery") }}
      </h1>
      <GalleryManagerButton v-if="activeTab === 'emojis' || activeTab === 'stickers'" :key="activeTab" />
    </div>
    <TabsUnderline
      v-model="activeTab"
      grid-class="grid-cols-2 @min-[21rem]:grid-cols-3 @min-[42rem]:grid-cols-6"
      :aria-label="t('dialog.gallery_icons.header')"
      :items="galleryTabs"
      :unmount-on-hide="false"
    >
      <template v-for="tab in galleryTabs" :key="tab.value" #[`label-${tab.value}`]>
        <span class="flex w-full max-w-28 flex-wrap items-baseline justify-between gap-x-1">
          <span>{{ tab.label }}</span>
          <span class="whitespace-nowrap text-xs tabular-nums">{{ tab.count }}</span>
        </span>
      </template>
      <template #gallery>
        <div @dragover.prevent @drop.prevent="uploadDroppedFiles($event, uploadGalleryImage)">
          <input id="GalleryUploadButton" type="file" accept="image/*" class="hidden" @change="onFileChangeGallery" />
          <GalleryUploadGrid
            :card-min="180"
            :is-uploading="isUploading"
            :is-refreshing="galleryStore.galleryDialogGalleryLoading"
            @refresh="galleryStore.refreshGalleryTable"
            @upload="displayGalleryUpload"
          >
            <Item
              v-for="(image, index) in galleryTable"
              :key="image.id"
              variant="outline"
              size="sm"
              class="p-0 x-hover-card hover:bg-accent hover:shadow-sm"
              as-child
            >
              <div v-if="latestFileUrl(image)" class="overflow-hidden rounded-[inherit]">
                <GalleryCardMedia :src="latestFileUrl(image)" :name="image.name" :index="index" :remove="() => deleteGalleryImage(image.id)">
                  <template #preview>
                    <img :src="latestFileUrl(image)" alt="" loading="lazy" class="aspect-[4/3] w-full rounded-t-md object-cover" />
                  </template>
                </GalleryCardMedia>
              </div>
            </Item>
          </GalleryUploadGrid>
        </div>
      </template>

      <template #icons>
        <div @dragover.prevent @drop.prevent="uploadDroppedFiles($event, uploadVRCPlusIcon)">
          <input id="VRCPlusIconUploadButton" type="file" accept="image/*" class="hidden" @change="onFileChangeVRCPlusIcon" />
          <GalleryUploadGrid
            :is-uploading="isUploading"
            :is-refreshing="galleryStore.galleryDialogIconsLoading"
            @refresh="galleryStore.refreshVRCPlusIconsTable"
            @upload="displayVRCPlusIconUpload"
          >
            <template #controls>
              <Button
                class="justify-self-start"
                variant="outline"
                size="sm"
                :disabled="currentUser.userIcon === currentUser.currentAvatarImageUrl"
                @click="setUserIcon('')"
              >
                <X />
                {{ t("dialog.gallery_icons.clear") }}
              </Button>
            </template>
            <Item
              v-for="(image, index) in VRCPlusIconsTable"
              :key="image.id"
              variant="outline"
              size="sm"
              class="p-0 x-hover-card hover:bg-accent hover:shadow-sm"
              :class="compareCurrentVRCPlusIcon(image.id) ? 'x-highlight-ring' : ''"
              as-child
            >
              <div v-if="latestFileUrl(image)" class="overflow-hidden rounded-[inherit]">
                <GalleryCardMedia :src="latestFileUrl(image)" :name="image.name" :index="index" :remove="() => deleteVRCPlusIcon(image.id)">
                  <template #preview>
                    <img :src="latestFileUrl(image)" alt="" loading="lazy" class="aspect-square w-full rounded-t-md object-cover" />
                  </template>
                  <template #actions="{ label }">
                    <Button
                      size="icon-sm"
                      class="rounded-full"
                      :aria-label="t('dialog.gallery_icons.use_icon', { label })"
                      :aria-pressed="compareCurrentVRCPlusIcon(image.id)"
                      :variant="compareCurrentVRCPlusIcon(image.id) ? 'default' : 'ghost'"
                      @click="setUserIcon(image.id)"
                    >
                      <Check />
                    </Button>
                  </template>
                </GalleryCardMedia>
              </div>
            </Item>
          </GalleryUploadGrid>
        </div>
      </template>

      <template #emojis>
        <GalleryEmojisTab :uploads="uploads" />
      </template>

      <template #stickers>
        <div @dragover.prevent @drop.prevent="uploadDroppedFiles($event, uploadSticker)">
          <input id="StickerUploadButton" type="file" accept="image/*" class="hidden" @change="onFileChangeSticker" />
          <GalleryUploadGrid
            :is-uploading="isUploading"
            :is-refreshing="galleryStore.galleryDialogStickersLoading"
            @refresh="galleryStore.refreshStickerTable"
            @upload="displayStickerUpload"
          >
            <Item
              v-for="(image, index) in stickerTable"
              :key="image.id"
              variant="outline"
              size="sm"
              class="p-0 x-hover-card hover:bg-accent hover:shadow-sm"
              as-child
            >
              <div v-if="latestFileUrl(image)" class="overflow-hidden">
                <GalleryCardMedia :src="latestFileUrl(image)" :name="image.name" :index="index" :remove="() => deleteSticker(image.id)">
                  <template #preview>
                    <img :src="latestFileUrl(image)" alt="" loading="lazy" class="aspect-square w-full rounded-t-md object-cover" />
                  </template>
                </GalleryCardMedia>
              </div>
            </Item>
          </GalleryUploadGrid>
        </div>
      </template>

      <template #prints>
        <GalleryPrintsTab :uploads="uploads" />
      </template>

      <template #inventory>
        <GalleryInventoryTab />
      </template>
    </TabsUnderline>

    <ImageCropDialog
      :open="cropDialogOpen"
      :title="cropDialogTitle"
      :aspect-ratio="cropDialogAspectRatio"
      :file="cropDialogFile"
      :previews="cropDialogPreviews"
      @update:open="!$event && closeCropDialog()"
      @confirm="onCropConfirm"
    />
  </div>
</template>

<script setup lang="ts">
import { ArrowLeft, Check, X } from "lucide-vue-next";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { toast } from "vue-sonner";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import type { ImageMask } from "vrchat";
import Button from "@/components/ui/button/Button.vue";
import Item from "@/components/ui/item/Item.vue";
import TabsUnderline from "@/components/ui/tabs/TabsUnderline.vue";
import { extractFileId } from "../../shared/utils/file-utils";
import { userRequest } from "../../api/user";
import { vrcPlusIconRequest } from "../../api/vrc-plus-icon";
import { vrcPlusImageRequest } from "../../api/vrc-plus-image";
import { useAuthStore } from "../../stores/auth";
import { useGalleryStore } from "../../stores/gallery";
import { addGalleryUpload } from "../../stores/gallery-items";
import { useUserStore } from "../../stores/user";
import { AppDebug } from "../../services/app-config";
import ImageCropDialog from "../../components/dialogs/ImageCropDialog.vue";
import GalleryCardMedia from "./components/GalleryCardMedia.vue";
import GalleryEmojisTab from "./components/GalleryEmojisTab.vue";
import GalleryInventoryTab from "./components/GalleryInventoryTab.vue";
import GalleryManagerButton from "./components/GalleryManagerButton.vue";
import GalleryPrintsTab from "./components/GalleryPrintsTab.vue";
import GalleryUploadGrid from "./components/GalleryUploadGrid.vue";
import { latestFileUrl } from "../../stores/gallery-items";
import { deleteFileAndRemove, logError, triggerFileInput } from "./composables/gallery-file-actions";
import { useGalleryUpload } from "./composables/use-gallery-upload";

defineOptions({ name: "GalleryView" });

type MaskUploadParams = {
  tag: "sticker";
  maskTag: ImageMask;
};

const { t } = useI18n();
const router = useRouter();
const route = useRoute();
const initialTab = route.query["tab"];
const activeTab = ref(initialTab ? String(initialTab) : "gallery");

watch(
  () => route.query["tab"],
  (tab) => {
    if (tab) {
      activeTab.value = String(tab);
    }
  }
);

const uploads = useGalleryUpload();
const {
  isUploading,
  uploadDroppedFiles,
  cropDialogOpen,
  cropDialogTitle,
  cropDialogAspectRatio,
  cropDialogFile,
  cropDialogPreviews,
  onCropConfirm,
  closeCropDialog,
  openImageUploadFlow,
} = uploads;

const galleryStore = useGalleryStore();
const { galleryTable, galleryDialogVisible, VRCPlusIconsTable, stickerTable, printTable, emojiTable, inventoryTable } = storeToRefs(galleryStore);

const { currentUser, isLocalUserVrcPlusSupporter } = storeToRefs(useUserStore());
const { cachedPermissions } = storeToRefs(useAuthStore());
const galleryTabs = computed(() => [
  { value: "gallery", label: t("dialog.gallery_icons.gallery"), count: `${galleryTable.value.length}/${cachedPermissions.value.maxUserGallery}` },
  { value: "icons", label: t("dialog.gallery_icons.icons"), count: `${VRCPlusIconsTable.value.length}/${cachedPermissions.value.maxUserIcons}` },
  { value: "emojis", label: t("dialog.gallery_icons.emojis"), count: `${emojiTable.value.length}/${cachedPermissions.value.maxUserEmoji}` },
  { value: "stickers", label: t("dialog.gallery_icons.stickers"), count: `${stickerTable.value.length}/${cachedPermissions.value.maxUserStickers}` },
  { value: "prints", label: t("dialog.gallery_icons.prints"), count: `${printTable.value.length}/${cachedPermissions.value.maxUserPrints}` },
  { value: "inventory", label: t("dialog.gallery_icons.inventory"), count: inventoryTable.value.length },
]);

onMounted(() => {
  galleryDialogVisible.value = true;
  galleryStore.loadGalleryData();
});

onBeforeUnmount(() => {
  galleryDialogVisible.value = false;
});

function isCurrentFile(currentUrl: string, fileId: string) {
  return fileId === extractFileId(currentUrl);
}

function goBack() {
  galleryDialogVisible.value = false;
  void router.push({ name: "tools" }).catch(logError);
}

async function uploadGalleryImage(base64Body: string) {
  await addGalleryUpload(galleryTable.value, vrcPlusImageRequest.uploadGalleryImage(base64Body));
}

function onFileChangeGallery(e: Event) {
  openImageUploadFlow(e, {
    inputSelector: "#GalleryUploadButton",
    aspectRatio: 4 / 3,
    previews: "photo",
    upload: async ({ base64Body }) => {
      await uploadGalleryImage(base64Body);
    },
  });
}

function displayGalleryUpload() {
  triggerFileInput("GalleryUploadButton");
}

function deleteGalleryImage(fileId: string) {
  return deleteFileAndRemove(fileId, galleryTable.value);
}

async function uploadVRCPlusIcon(base64Body: string) {
  await addGalleryUpload(VRCPlusIconsTable.value, vrcPlusIconRequest.uploadVRCPlusIcon(base64Body));
}

function onFileChangeVRCPlusIcon(e: Event) {
  openImageUploadFlow(e, {
    inputSelector: "#VRCPlusIconUploadButton",
    aspectRatio: 1 / 1,
    previews: "icon",
    errorMessage: "Failed to upload VRC+ icon",
    upload: async ({ base64Body }) => {
      await uploadVRCPlusIcon(base64Body);
    },
  });
}

function displayVRCPlusIconUpload() {
  triggerFileInput("VRCPlusIconUploadButton");
}

function setUserIcon(fileId: string) {
  if (!isLocalUserVrcPlusSupporter.value) {
    toast.error(t("message.vrcplus.required"));
    return;
  }
  let userIcon = "";
  if (fileId) {
    userIcon = `${AppDebug.endpointDomain}/file/${fileId}/1`;
  }
  if (userIcon === currentUser.value.iconUrl) {
    return;
  }
  void userRequest
    .saveProfile({
      userIcon,
    })
    .then(() => {
      toast.success(t("message.gallery.profile_icon_changed"));
    })
    .catch(logError);
}

function compareCurrentVRCPlusIcon(userIcon: string) {
  return isCurrentFile(currentUser.value.iconUrl, userIcon);
}

function deleteVRCPlusIcon(fileId: string) {
  return deleteFileAndRemove(fileId, VRCPlusIconsTable.value);
}

async function uploadSticker(base64Body: string) {
  const params: MaskUploadParams = {
    tag: "sticker",
    maskTag: "square",
  };
  await addGalleryUpload(stickerTable.value, vrcPlusImageRequest.uploadSticker(base64Body, params));
}

function onFileChangeSticker(e: Event) {
  openImageUploadFlow(e, {
    inputSelector: "#StickerUploadButton",
    aspectRatio: 1 / 1,
    upload: async ({ base64Body }) => {
      await uploadSticker(base64Body);
    },
  });
}

function displayStickerUpload() {
  triggerFileInput("StickerUploadButton");
}

function deleteSticker(fileId: string) {
  return deleteFileAndRemove(fileId, stickerTable.value);
}
</script>
