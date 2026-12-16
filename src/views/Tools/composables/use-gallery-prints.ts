import { storeToRefs } from "pinia";
import { toast } from "vue-sonner";
import { vrcPlusImageRequest } from "../../../api/vrc-plus-image";
import { database } from "../../../services/database";
import { useGalleryStore } from "../../../stores/gallery";
import { addGalleryUpload } from "../../../stores/gallery-items";
import { logError, removeItemById, triggerFileInput } from "./gallery-file-actions";
import type { GalleryUpload } from "./use-gallery-upload";

function readFileDate(file: File): Date {
  const lastModifiedDate: unknown = Reflect.get(file, "lastModifiedDate");
  return lastModifiedDate instanceof Date ? lastModifiedDate : new Date();
}

export function useGalleryPrints(uploads: GalleryUpload) {
  const { printUploadNote, printCropBorder, printTable, favoritePrintIds } = storeToRefs(useGalleryStore());

  async function uploadPrint(base64Body: string, date: Date) {
    const timestamp = date.toISOString().slice(0, 19);
    const params = {
      note: printUploadNote.value,

      timestamp,
    };
    const isCropWhiteBorder = printCropBorder.value;
    await addGalleryUpload(printTable.value, vrcPlusImageRequest.uploadPrint(base64Body, isCropWhiteBorder, params));
  }

  function onFileChangePrint(e: Event) {
    uploads.openImageUploadFlow(e, {
      inputSelector: "#PrintUploadButton",
      aspectRatio: 16 / 9,
      upload: async ({ base64Body }) => {
        const date = new Date();
        date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
        await uploadPrint(base64Body, date);
      },
    });
  }

  function displayPrintUpload() {
    triggerFileInput("PrintUploadButton");
  }

  function deletePrint(printId: string) {
    if (favoritePrintIds.value.has(printId)) {
      toast.warning("This print is in your favorites", {
        description: "Please remove it from your favorites before deleting it.",
      });
      return;
    }
    return vrcPlusImageRequest
      .deletePrint(printId)
      .then((args) => {
        removeItemById(printTable.value, args.printId);
      })
      .catch(logError);
  }

  function toggleFavoritePrint(printId: string) {
    if (favoritePrintIds.value.has(printId)) {
      database.removePrintFromFavorites(printId);
      favoritePrintIds.value.delete(printId);
    } else {
      database.addPrintToFavorites(printId);
      favoritePrintIds.value.add(printId);
    }
  }

  function handleDropPrint(event: DragEvent) {
    return uploads.uploadDroppedFiles(event, (body, file) => uploadPrint(body, readFileDate(file)));
  }

  return {
    printUploadNote,
    printCropBorder,
    printTable,
    favoritePrintIds,
    onFileChangePrint,
    displayPrintUpload,
    deletePrint,
    toggleFavoritePrint,
    handleDropPrint,
  };
}
