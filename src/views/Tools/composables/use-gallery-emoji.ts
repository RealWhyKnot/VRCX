import { computed, ref } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";
import type { ImageAnimationStyle, ImageLoopStyle, ImageMask } from "vrchat";
import { vrcPlusImageRequest } from "../../../api/vrc-plus-image";
import { emojiAnimationStyleList, emojiAnimationStyleUrl } from "../../../shared/constants/emoji";
import { getEmojiFileName } from "../../../shared/utils/gallery";
import { useGalleryStore } from "../../../stores/gallery";
import { addGalleryUpload } from "../../../stores/gallery-items";
import type { GalleryFile } from "../../../stores/gallery-types";
import { deleteFileAndRemove, triggerFileInput } from "./gallery-file-actions";
import type { GalleryUpload } from "./use-gallery-upload";

type EmojiFileNameInfo = {
  name: string;
  animationStyle: string;
  frames?: number;
  framesOverTime?: number;
  loopStyle?: ImageLoopStyle;
};

type EmojiUploadParams = {
  tag: "emoji" | "emojianimated";
  animationStyle: ImageAnimationStyle;
  maskTag: ImageMask;
  frames?: number;
  framesOverTime?: number;
  loopStyle?: ImageLoopStyle;
};

const imageAnimationStyles = [
  "aura",
  "bats",
  "bees",
  "bounce",
  "cloud",
  "confetti",
  "crying",
  "dislike",
  "fire",
  "idea",
  "lasers",
  "like",
  "magnet",
  "mistletoe",
  "money",
  "noise",
  "orbit",
  "pizza",
  "rain",
  "rotate",
  "shake",
  "snow",
  "snowball",
  "spin",
  "splash",
  "stop",
  "zzz",
] as const satisfies readonly ImageAnimationStyle[];

function isImageAnimationStyle(value: string): value is ImageAnimationStyle {
  return imageAnimationStyles.some((style) => style === value);
}

export function useGalleryEmoji(uploads: GalleryUpload) {
  const { t } = useI18n();
  const { emojiTable } = storeToRefs(useGalleryStore());

  const emojiAnimFps = ref(15);
  const emojiAnimFrameCount = ref(4);
  const emojiAnimType = ref(false);
  const emojiAnimationStyle = ref("Stop");
  const emojiAnimLoopPingPong = ref(false);

  const emojiStyleFileNames = new Map(Object.entries(emojiAnimationStyleList));

  function emojiStyleImageUrl(value: string | number): string {
    return `${emojiAnimationStyleUrl}${emojiStyleFileNames.get(String(value)) ?? ""}`;
  }

  const emojiStylePickerGroups = computed(() => [
    {
      key: "emojiAnimationStyles",
      label: t("dialog.gallery_icons.emoji_animation_styles"),
      items: Object.keys(emojiAnimationStyleList).map((styleName) => ({
        value: styleName,
        label: styleName,
        search: styleName,
      })),
    },
  ]);

  function emojiFileName(image: GalleryFile): string {
    const info: EmojiFileNameInfo = {
      name: image.name,
      animationStyle: String(image.animationStyle),
    };
    if (image.frames !== undefined) {
      info.frames = image.frames;
    }
    if (image.framesOverTime !== undefined) {
      info.framesOverTime = image.framesOverTime;
    }
    if (image.loopStyle !== undefined) {
      info.loopStyle = image.loopStyle;
    }
    return getEmojiFileName(info);
  }

  function parseEmojiFileName(fileName: string) {
    const baseName = fileName.replace(/\.[^/.]+$/, "");
    for (const part of baseName.split("_")) {
      const style = /^([a-z]+)animationStyle$/i.exec(part)?.[1]?.toLowerCase();
      if (style) {
        const label = Object.keys(emojiAnimationStyleList).find((name) => name.toLowerCase() === style);
        if (label) {
          emojiAnimType.value = false;
          emojiAnimLoopPingPong.value = false;
          emojiAnimationStyle.value = label;
        }
      }
      const frames = Number(/^(\d+)frames$/i.exec(part)?.[1]);
      if (frames >= 2 && frames <= 64) {
        emojiAnimType.value = true;
        emojiAnimFrameCount.value = frames;
      }
      const fps = Number(/^(\d+)fps$/i.exec(part)?.[1]);
      if (fps >= 1 && fps <= 64) {
        emojiAnimFps.value = fps;
      }
      const loop = /^(linear|pingpong)loopStyle$/i.exec(part)?.[1];
      if (loop) {
        emojiAnimLoopPingPong.value = loop.toLowerCase() === "pingpong";
      }
    }
  }

  async function uploadEmoji(base64Body: string) {
    const animationStyle = emojiAnimationStyle.value.toLowerCase();
    if (!isImageAnimationStyle(animationStyle)) {
      throw new Error(`unsupported emoji animation style: ${animationStyle}`);
    }
    const params: EmojiUploadParams = {
      tag: emojiAnimType.value ? "emojianimated" : "emoji",
      animationStyle,
      maskTag: "square",
    };
    if (emojiAnimType.value) {
      params.frames = emojiAnimFrameCount.value;
      params.framesOverTime = emojiAnimFps.value;
      if (emojiAnimLoopPingPong.value) {
        params.loopStyle = "pingpong";
      }
    }
    await addGalleryUpload(emojiTable.value, vrcPlusImageRequest.uploadEmoji(base64Body, params));
  }

  function onFileChangeEmoji(e: Event) {
    uploads.openImageUploadFlow(e, {
      inputSelector: "#EmojiUploadButton",
      aspectRatio: 1 / 1,
      upload: async ({ base64Body, file }) => {
        parseEmojiFileName(file.name);
        await uploadEmoji(base64Body);
      },
    });
  }

  function displayEmojiUpload() {
    triggerFileInput("EmojiUploadButton");
  }

  function deleteEmoji(fileId: string) {
    return deleteFileAndRemove(fileId, emojiTable.value);
  }

  function handleDropEmoji(event: DragEvent) {
    return uploads.uploadDroppedFiles(event, uploadEmoji);
  }

  return {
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
  };
}
