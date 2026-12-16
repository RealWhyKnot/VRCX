import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";
import { useUserStore } from "@/stores/user";
import { handleImageUploadInput } from "../../../coordinators/image-upload-coordinator";
import { readFileAsBase64, withUploadTimeout } from "../../../shared/utils/image-upload";
import type { UploadPreviewKind } from "../../../shared/utils/upload-previews";

export type ImageUploadPayload = {
  file: File;
  blob: Blob;
  base64Body: string;
};

type ImageUploadFlowOptions = {
  inputSelector: string;
  aspectRatio: number;
  previews?: UploadPreviewKind;
  upload: (payload: ImageUploadPayload) => Promise<void>;
  errorMessage?: string;
};

type CropUploadHandler = (blob: Blob) => Promise<void>;

export function useGalleryUpload() {
  const { t } = useI18n();

  const user = useUserStore();
  const pendingUploads = ref(0);
  const isUploading = computed(() => pendingUploads.value > 0);

  const cropDialogOpen = ref(false);
  const cropDialogTitle = ref("");
  const cropDialogAspectRatio = ref(4 / 3);
  const cropDialogFile = ref<File | null>(null);
  const cropDialogPreviews = ref<UploadPreviewKind | null>(null);
  const cropDialogUploadHandler = ref<CropUploadHandler | null>(null);

  function startUpload() {
    pendingUploads.value += 1;
  }

  function finishUpload() {
    pendingUploads.value = Math.max(0, pendingUploads.value - 1);
  }

  function openCropDialog(file: File, title: string, aspectRatio: number, previews: UploadPreviewKind | null, handler: CropUploadHandler) {
    cropDialogPreviews.value = previews;
    cropDialogTitle.value = title;
    cropDialogAspectRatio.value = aspectRatio;
    cropDialogFile.value = file;
    cropDialogUploadHandler.value = handler;
    cropDialogOpen.value = true;
  }

  function closeCropDialog() {
    cropDialogOpen.value = false;
    cropDialogFile.value = null;
    cropDialogUploadHandler.value = null;
    cropDialogPreviews.value = null;
  }

  async function onCropConfirm(blob: File | Blob | null) {
    const handler = cropDialogUploadHandler.value;
    if (!handler) {
      return;
    }
    cropDialogUploadHandler.value = null;
    try {
      if (blob) await handler(blob);
    } finally {
      closeCropDialog();
    }
  }

  async function uploadDroppedFiles(event: DragEvent, upload: (body: string, file: File) => Promise<void>) {
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (!files.length || isUploading.value || cropDialogOpen.value) {
      return;
    }
    if (!user.isLocalUserVrcPlusSupporter) {
      toast.error(t("message.vrcplus.required"));
      return;
    }
    const owner = user.currentUser.id;
    startUpload();
    try {
      for (const file of files) {
        if (owner !== user.currentUser.id) return;
        if (!file.type.startsWith("image/") || file.size === 0) {
          toast.error(t("message.file.not_image"));
          continue;
        }
        if (file.size >= 20_000_000) {
          toast.error(t("message.file.too_large"));
          continue;
        }
        const body = await withUploadTimeout(readFileAsBase64(file));
        if (owner !== user.currentUser.id) return;
        await withUploadTimeout(upload(body, file));
      }
    } catch (error) {
      console.error("Gallery upload failed:", error);
      toast.error(t("message.upload.error"));
    } finally {
      finishUpload();
    }
  }

  function openImageUploadFlow(e: Event, { inputSelector, aspectRatio, previews, upload, errorMessage = "Failed to upload" }: ImageUploadFlowOptions) {
    const { file, clearInput } = handleImageUploadInput(e, {
      inputSelector,
      tooLargeMessage: () => t("message.file.too_large"),
      invalidTypeMessage: () => t("message.file.not_image"),
    });
    if (!file || isUploading.value || cropDialogOpen.value) {
      clearInput();
      return;
    }
    const owner = user.currentUser.id;
    clearInput();
    openCropDialog(file, t("dialog.change_content_image.upload"), aspectRatio, previews ?? null, async (blob) => {
      startUpload();
      try {
        await withUploadTimeout(
          (async () => {
            const base64Body = await readFileAsBase64(blob);
            if (owner !== user.currentUser.id) throw new Error("Gallery account changed");
            await upload({
              file,
              blob,
              base64Body,
            });
          })()
        );
        toast.success(t("message.upload.success"));
      } catch (error) {
        console.error(errorMessage, error);
        toast.error(t("message.upload.error"));
      } finally {
        finishUpload();
      }
    });
  }

  return {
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
  };
}

export type GalleryUpload = ReturnType<typeof useGalleryUpload>;
