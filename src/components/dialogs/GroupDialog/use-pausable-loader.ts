import { ref, type Ref } from "vue";
import * as workerTimers from "worker-timers";

export type PausableLoaderDeps = {
  isLoading: Ref<boolean>;
  isDone: Ref<boolean>;
  isVisible: () => boolean;
  loadFirstPage: () => Promise<void>;
  loadNextPage: () => Promise<void>;
  delayMs?: number;
};

export function usePausableLoader({ isLoading, isDone, isVisible, loadFirstPage, loadNextPage, delayMs = 1000 }: PausableLoaderDeps) {
  const isRunning = ref(false);
  let isStopped = false;
  let runId = 0;
  let skipDelay: (() => void) | null = null;

  async function loadAll(options: { restart?: boolean } = {}) {
    if (isLoading.value) {
      return;
    }
    if (options.restart || !isStopped || isDone.value) {
      await loadFirstPage();
    }
    await loadRemaining();
  }

  async function loadRemaining() {
    const id = ++runId;
    isStopped = false;
    isRunning.value = true;
    try {
      while (id === runId && isVisible() && !isDone.value) {
        isLoading.value = true;
        await new Promise<void>((resolve) => {
          skipDelay = resolve;
          workerTimers.setTimeout(resolve, delayMs);
        });
        isLoading.value = false;
        if (id !== runId) {
          return;
        }
        await loadNextPage();
      }
    } finally {
      if (id === runId) {
        isRunning.value = false;
      }
    }
  }

  function cancel() {
    runId++;
    isRunning.value = false;
    skipDelay?.();
    skipDelay = null;
  }

  function reset() {
    cancel();
    isStopped = false;
  }

  function stop() {
    if (!isRunning.value) {
      return;
    }
    cancel();
    isStopped = true;
  }

  return {
    isRunning,
    loadAll,
    stop,
    reset,
  };
}
