<template>
  <Dialog
    :open="open"
    @update:open="
      (v) => {
        if (!v) cancelCrop();
      }
    "
  >
    <DialogContent class="x-dialog grid-cols-1 gap-3 p-4 sm:max-w-212.5 sm:p-6">
      <DialogHeader class="min-w-0 max-sm:pl-10">
        <DialogTitle>{{ title }}</DialogTitle>
      </DialogHeader>

      <div v-if="cropperImageSrc && autoResize" class="min-w-0">
        <img :src="cropperImageSrc" :class="[previews ? 'h-80' : 'h-100', 'max-h-[min(52vh,100vw)] w-full object-contain']" />
        <UploadPreviews v-if="previews" :kind="previews" :src="cropperImageSrc" />
      </div>
      <div v-else-if="cropperImageSrc" class="min-w-0">
        <Cropper
          ref="cropperRef"
          :class="[previews ? 'h-80' : 'h-100', 'max-h-[min(52vh,100vw)]']"
          :src="cropperImageSrc"
          :stencil-props="{ aspectRatio, movable: !loading, resizable: !loading }"
          :move-image="!loading"
          :resize-image="!loading"
          :image-restriction="freeMode ? 'none' : 'stencil'"
          @ready="handleCropperReady"
          @change="onCropperChange"
        />

        <div class="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
          <div class="flex items-center gap-1">
            <TooltipWrapper :content="t('dialog.image_crop.rotate_left')">
              <Button
                size="icon-sm"
                variant="outline"
                class="rounded-full"
                :disabled="loading"
                :aria-label="t('dialog.image_crop.rotate_left')"
                @click="cropperRef?.rotate(-90)"
              >
                <RotateCcw class="h-4 w-4" />
              </Button>
            </TooltipWrapper>
            <TooltipWrapper :content="t('dialog.image_crop.rotate_right')">
              <Button
                size="icon-sm"
                variant="outline"
                class="rounded-full"
                :disabled="loading"
                :aria-label="t('dialog.image_crop.rotate_right')"
                @click="cropperRef?.rotate(90)"
              >
                <RotateCw class="h-4 w-4" />
              </Button>
            </TooltipWrapper>
          </div>
          <div class="flex items-center gap-1">
            <TooltipWrapper :content="t('dialog.image_crop.flip_h')">
              <Button
                size="icon-sm"
                variant="outline"
                class="rounded-full"
                :disabled="loading"
                :aria-label="t('dialog.image_crop.flip_h')"
                @click="cropperRef?.flip(true, false)"
              >
                <FlipHorizontal class="h-4 w-4" />
              </Button>
            </TooltipWrapper>
            <TooltipWrapper :content="t('dialog.image_crop.flip_v')">
              <Button
                size="icon-sm"
                variant="outline"
                class="rounded-full"
                :disabled="loading"
                :aria-label="t('dialog.image_crop.flip_v')"
                @click="cropperRef?.flip(false, true)"
              >
                <FlipVertical class="h-4 w-4" />
              </Button>
            </TooltipWrapper>
          </div>
          <div class="flex items-center gap-1">
            <TooltipWrapper :content="freeMode ? t('dialog.image_crop.mode_fit') : t('dialog.image_crop.mode_free')">
              <Button
                data-testid="crop-mode-toggle"
                size="icon-sm"
                :variant="freeMode ? 'default' : 'outline'"
                class="rounded-full"
                :disabled="loading"
                :aria-label="freeMode ? t('dialog.image_crop.mode_fit') : t('dialog.image_crop.mode_free')"
                @click="toggleMode"
              >
                <Expand v-if="freeMode" class="h-4 w-4" />
                <Frame v-else class="h-4 w-4" />
              </Button>
            </TooltipWrapper>

            <TooltipWrapper :content="t('dialog.image_crop.reset')">
              <Button size="icon-sm" variant="outline" class="rounded-full" :disabled="loading" :aria-label="t('dialog.image_crop.reset')" @click="handleReset">
                <RefreshCw class="h-4 w-4" />
              </Button>
            </TooltipWrapper>
          </div>
          <div class="flex items-center gap-1">
            <TooltipWrapper :content="t('dialog.image_crop.zoom_out')">
              <Button
                size="icon-sm"
                variant="ghost"
                class="rounded-full"
                :disabled="loading"
                :aria-label="t('dialog.image_crop.zoom_out')"
                @click="cropperRef?.zoom(0.8)"
              >
                <ZoomOut class="h-3.5 w-3.5" />
              </Button>
            </TooltipWrapper>
            <Slider
              v-model="zoomSliderValue"
              :thumb-label="t('status_bar.zoom')"
              :min="0"
              :max="100"
              :step="1"
              :disabled="loading"
              class="w-28"
              @value-commit="onZoomCommit"
            />
            <TooltipWrapper :content="t('dialog.image_crop.zoom_in')">
              <Button
                size="icon-sm"
                variant="ghost"
                class="rounded-full"
                :disabled="loading"
                :aria-label="t('dialog.image_crop.zoom_in')"
                @click="cropperRef?.zoom(1.2)"
              >
                <ZoomIn class="h-3.5 w-3.5" />
              </Button>
            </TooltipWrapper>
          </div>
        </div>
        <UploadPreviews v-if="previews && previewSrc" :kind="previews" :src="previewSrc" />
      </div>

      <DialogFooter class="min-w-0 flex-row flex-wrap items-center justify-end">
        <template v-if="cropperImageSrc">
          <label class="inline-flex min-h-8 items-center gap-2 mr-auto max-sm:w-full">
            <Checkbox v-model="autoResize" :disabled="loading" />
            <span class="text-sm">{{ t("dialog.image_crop.auto_resize") }}</span>
          </label>
          <Button variant="secondary" size="sm" :disabled="loading" @click="cancelCrop">
            {{ t("dialog.change_content_image.cancel") }}
          </Button>
          <Button size="sm" :disabled="loading" @click="onConfirmCrop">
            <Spinner v-if="loading" />
            {{ loading ? t("message.upload.loading") : t("dialog.change_content_image.upload") }}
          </Button>
        </template>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { Expand, FlipHorizontal, FlipVertical, Frame, RefreshCw, RotateCcw, RotateCw, ZoomIn, ZoomOut } from "lucide-vue-next";
import Dialog from "@/components/ui/dialog/Dialog.vue";
import DialogContent from "@/components/ui/dialog/DialogContent.vue";
import DialogFooter from "@/components/ui/dialog/DialogFooter.vue";
import DialogHeader from "@/components/ui/dialog/DialogHeader.vue";
import DialogTitle from "@/components/ui/dialog/DialogTitle.vue";
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Button from "@/components/ui/button/Button.vue";
import Checkbox from "@/components/ui/checkbox/Checkbox.vue";
import { Cropper } from "vue-advanced-cropper";
import Slider from "@/components/ui/slider/Slider.vue";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { useI18n } from "vue-i18n";

import TooltipWrapper from "@/components/ui/tooltip/TooltipWrapper.vue";

import UploadPreviews from "./UploadPreviews.vue";
import type { UploadPreviewKind } from "../../shared/utils/upload-previews";
import { useImageCropper } from "../../composables/use-image-cropper";
import { configRepository } from "../../services/config";
import { logFailure } from "../../stores/log-failure";

import "vue-advanced-cropper/dist/style.css";

type CropChangeResult = {
  visibleArea?: { width: number } | undefined;
  image?: { width: number } | undefined;
};

const { t } = useI18n();

const props = withDefaults(
  defineProps<{
    open: boolean;
    title?: string;
    aspectRatio?: number;
    file?: File | null;
    previews?: UploadPreviewKind | null;
  }>(),
  {
    title: "",
    aspectRatio: 4 / 3,
    file: null,
    previews: null,
  }
);

const emit = defineEmits<{
  "update:open": [isOpen: boolean];
  confirm: [file: File | Blob | null];
}>();

const loading = ref(false);
const freeMode = ref(false);
const fitCropperToken = ref(0);

const zoomSliderValue = ref([50]);
const lastZoomRatio = ref(1);

const MIN_ZOOM_RATIO = 0.3;
const MAX_ZOOM_RATIO = 5;
const LOG_MIN = Math.log(MIN_ZOOM_RATIO);
const LOG_MAX = Math.log(MAX_ZOOM_RATIO);

const { cropperRef, cropperImageSrc, resetCropState, loadImageForCrop, getCroppedBlob, getPreviewUrl } = useImageCropper();

const previewSrc = ref("");
let previewFrame = 0;

function cancelPreview() {
  if (previewFrame !== 0) {
    cancelAnimationFrame(previewFrame);
    previewFrame = 0;
  }
}

function schedulePreview() {
  if (!props.previews || previewFrame !== 0) return;
  previewFrame = requestAnimationFrame(() => {
    previewFrame = 0;
    previewSrc.value = getPreviewUrl();
  });
}

onBeforeUnmount(cancelPreview);

const autoResize = ref(false);
onMounted(async () => {
  autoResize.value = await configRepository.getBool("VRCX_imageCropAutoResize", false);
});

watch(autoResize, (isAutoResize) => {
  void configRepository.setBool("VRCX_imageCropAutoResize", isAutoResize).catch(logFailure("Saving the auto resize setting failed:"));
});

watch(
  () => props.file,
  (file) => {
    if (file) {
      loadImageForCrop(file);
    }
  }
);

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) {
      loading.value = false;
      freeMode.value = false;
      zoomSliderValue.value = [50];
      lastZoomRatio.value = 1;
      cancelPreview();
      previewSrc.value = "";
      resetCropState();
    }
  }
);

watch(
  () => freeMode.value,
  (isFree, wasFree) => {
    if (!isFree && wasFree) {
      void scheduleFitCropper().catch(logFailure("Fitting the crop area failed:"));
    }
  },
  { flush: "post" }
);

function onCropperChange(result: CropChangeResult) {
  schedulePreview();
  if (!result.visibleArea || !result.image) return;
  const ratio = result.image.width / result.visibleArea.width;
  lastZoomRatio.value = ratio;
  const normalized = ((Math.log(ratio) - LOG_MIN) / (LOG_MAX - LOG_MIN)) * 100;
  zoomSliderValue.value = [Math.max(0, Math.min(100, Math.round(normalized)))];
}

function onZoomCommit(value: number[]) {
  const target = Number(value[0]);
  const targetRatio = Math.exp(LOG_MIN + (target / 100) * (LOG_MAX - LOG_MIN));
  const factor = targetRatio / lastZoomRatio.value;
  cropperRef.value?.zoom(factor);
}

function fillCropper() {
  cropperRef.value?.setCoordinates(
    ({ imageSize }) => ({
      left: 0,
      top: 0,
      width: imageSize.width,
      height: imageSize.height,
    }),
    {
      transitions: false,
      autoZoom: false,
    }
  );
}

async function scheduleFitCropper() {
  const token = ++fitCropperToken.value;
  await nextTick();
  await nextTick();

  if (fitCropperToken.value !== token || freeMode.value) {
    return;
  }

  fillCropper();
}

function handleCropperReady() {
  if (!freeMode.value) {
    void scheduleFitCropper().catch(logFailure("Fitting the crop area failed:"));
  }
}

function toggleMode() {
  freeMode.value = !freeMode.value;
}

function handleReset() {
  freeMode.value = false;
  void scheduleFitCropper().catch(logFailure("Fitting the crop area failed:"));
}

function cancelCrop() {
  resetCropState();
  emit("update:open", false);
}

async function onConfirmCrop() {
  loading.value = true;
  if (autoResize.value) {
    emit("confirm", props.file);
    return;
  }
  try {
    const blob = await getCroppedBlob(props.file);
    if (!blob) {
      loading.value = false;
      return;
    }
    emit("confirm", blob);
  } catch {
    loading.value = false;
  }
}
</script>
