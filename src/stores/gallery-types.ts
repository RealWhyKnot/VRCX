import type { File, InventoryItem, Print } from "vrchat";
import type { Json } from "../types/vrcx";

export type GalleryFile = Json<File>;

export type GalleryPrint = Json<Print>;

export type GalleryEmojiMetadata = {
  frames?: number | null;
  framesOverTime?: number | null;
  loopStyle?: string | null;
};

export type GalleryInventoryItem = Json<InventoryItem> & {
  last_equipped_at?: string | null | undefined;
  metadata: Json<InventoryItem["metadata"]> & GalleryEmojiMetadata;
};

export type GalleryFileRequestArgs = {
  json: GalleryFile;
};

export type GalleryQueueItem = {
  inventoryId: string;
  userId: string;
};

export type GalleryTimerId = ReturnType<typeof setInterval>;

export type GalleryState = {
  printCache: string[];
  printQueue: string[];
  printQueueWorker: GalleryTimerId | null;
  instanceInventoryCache: string[];
  instanceInventoryQueue: GalleryQueueItem[];
  instanceInventoryQueueWorker: GalleryTimerId | null;
};
