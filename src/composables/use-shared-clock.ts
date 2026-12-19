import { getCurrentScope, onScopeDispose, shallowRef } from "vue";
import type { ShallowRef } from "vue";

type ClockEntry = {
  now: ShallowRef<number>;
  subscribers: number;
  timer: ReturnType<typeof setInterval> | null;
};

const clocks = new Map<number, ClockEntry>();
let isVisibilityBound = false;

function handleVisibilityChange(): void {
  if (typeof document === "undefined" || document.hidden) {
    return;
  }
  const timestamp = Date.now();
  for (const entry of clocks.values()) {
    entry.now.value = timestamp;
  }
}

function bindVisibilityListener(): void {
  if (isVisibilityBound || typeof document === "undefined") {
    return;
  }
  document.addEventListener("visibilitychange", handleVisibilityChange);
  isVisibilityBound = true;
}

function unbindVisibilityListenerIfIdle(): void {
  if (!isVisibilityBound || clocks.size > 0 || typeof document === "undefined") {
    return;
  }
  document.removeEventListener("visibilitychange", handleVisibilityChange);
  isVisibilityBound = false;
}

export function useSharedClock(intervalMs: number): Readonly<ShallowRef<number>> {
  let entry = clocks.get(intervalMs);
  if (!entry) {
    const now = shallowRef(Date.now());
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) {
        return;
      }
      now.value = Date.now();
    }, intervalMs);
    entry = {
      now,
      subscribers: 0,
      timer,
    };
    clocks.set(intervalMs, entry);
    bindVisibilityListener();
  } else {
    entry.now.value = Date.now();
  }

  entry.subscribers += 1;
  const activeEntry = entry;

  if (getCurrentScope()) {
    onScopeDispose(() => {
      activeEntry.subscribers -= 1;
      if (activeEntry.subscribers <= 0) {
        if (activeEntry.timer !== null) {
          clearInterval(activeEntry.timer);
          activeEntry.timer = null;
        }
        clocks.delete(intervalMs);
        unbindVisibilityListenerIfIdle();
      }
    });
  }

  return activeEntry.now;
}
