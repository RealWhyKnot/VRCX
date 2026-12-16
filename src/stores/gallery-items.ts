import type { Ref } from "vue";
import type { GalleryFile } from "./gallery-types";

type GalleryItem = { id: string };

export function latestGalleryVersion(file: GalleryFile) {
  const version = Array.isArray(file.versions) ? file.versions.at(-1) : undefined;
  const url = version?.file?.url;
  return typeof url === "string" && url.trim() ? version : undefined;
}

export function latestFileUrl(file: GalleryFile): string {
  return latestGalleryVersion(file)?.file?.url ?? "";
}

export function addGalleryItem<T extends GalleryItem>(items: T[], item: T | null | undefined) {
  if (!item?.id) {
    throw new Error("Missing uploaded item ID");
  }
  const index = items.findIndex((entry) => entry.id === item.id);
  if (index >= 0) {
    items.splice(index, 1);
  }
  items.unshift(item);
}

export async function addGalleryUpload<T extends GalleryItem>(items: T[], response: Promise<{ json: T }>) {
  const { json } = await response;
  addGalleryItem(items, json);
}

function mergeGalleryItems<T extends GalleryItem>(before: Map<string, T>, current: T[], incoming: readonly (T | null | undefined)[]) {
  const changed = current.filter((item) => before.get(item.id) !== item);
  for (const item of current) {
    before.delete(item.id);
  }
  const seen = new Set([...before.keys(), ...changed.map((item) => item.id)]);
  for (const item of incoming) {
    if (item?.id && !seen.has(item.id)) {
      changed.push(item);
      seen.add(item.id);
    }
  }
  return changed;
}

export function createGalleryLoader<T extends GalleryItem>(items: Ref<T[]>, isLoading: Ref<boolean>) {
  let revision = 0;
  let pending: Promise<void> | undefined;

  function reset() {
    revision++;
    pending = undefined;
    items.value = [];
    isLoading.value = false;
  }

  function refresh(load: () => Promise<T[]>, { afterMutation = false } = {}) {
    if (pending && !afterMutation) return pending;
    const current = ++revision;
    isLoading.value = true;
    async function run() {
      if (current !== revision) return;
      const before = new Map(items.value.map((item) => [item.id, item]));
      const result = await load();
      if (current === revision) {
        const merged = mergeGalleryItems(before, items.value, result);
        items.value.length = 0;
        for (const item of merged) {
          items.value.push(item);
        }
      }
    }
    pending = Promise.resolve(pending)
      .then(run, run)
      .finally(() => {
        if (current === revision) {
          pending = undefined;
          isLoading.value = false;
        }
      });
    return pending;
  }

  return { reset, refresh };
}
