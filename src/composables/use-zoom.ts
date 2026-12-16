import { createSharedComposable, useEventListener } from "@vueuse/core";
import { onScopeDispose, readonly, ref } from "vue";
import { logFailure } from "@/stores/log-failure";

const readFailed = logFailure("Reading the zoom level failed:");
const writeFailed = logFailure("Setting the zoom level failed:");

async function waitForZoom<T>(operation: Promise<T>): Promise<T> {
  let timeout: number | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timeout = window.setTimeout(() => reject(new Error("Zoom request timed out")), 5000);
      }),
    ]);
  } finally {
    window.clearTimeout(timeout);
  }
}

export const useZoom = createSharedComposable(() => {
  const zoomLevel = ref(100);
  let revision = 0;
  let isSaving = false;
  let isDisposed = false;

  async function refreshZoom() {
    if (isSaving) return;
    const current = ++revision;
    const zoom = await waitForZoom(window.AppApi.GetZoom());
    if (current === revision && Number.isFinite(zoom)) {
      zoomLevel.value = Math.round((zoom + 10) * 10);
    }
  }

  async function saveZoom(previous: number) {
    isSaving = true;
    try {
      while (!isDisposed && zoomLevel.value !== previous) {
        const target = zoomLevel.value;
        try {
          await waitForZoom(window.AppApi.SetZoom(target / 10 - 10));
          previous = target;
        } catch (error) {
          writeFailed(error);
          if (target === zoomLevel.value) {
            zoomLevel.value = previous;
            break;
          }
        }
      }
    } finally {
      isSaving = false;
    }
  }

  function setZoomLevel(value: number | null | undefined) {
    if (value == null || !Number.isFinite(value) || value <= 0 || value === zoomLevel.value) return;
    const previous = zoomLevel.value;
    revision++;
    zoomLevel.value = value;
    if (!isSaving) {
      void saveZoom(previous).catch(writeFailed);
    }
  }

  useEventListener(window, "wheel", (event) => {
    if (event.ctrlKey) {
      void refreshZoom().catch(readFailed);
    }
  });
  onScopeDispose(() => {
    isDisposed = true;
    revision++;
  });
  void refreshZoom().catch(readFailed);

  return { zoomLevel: readonly(zoomLevel), setZoomLevel, refreshZoom };
});
