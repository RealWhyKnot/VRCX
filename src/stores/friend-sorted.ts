import { shallowRef } from "vue";
import type { ShallowRef } from "vue";

import { getFriendsSortFunction } from "../shared/utils/friend";
import type { FriendContext } from "./friend-types";

export type SortedFriends = {
  list: ShallowRef<FriendContext[]>;
  reset: () => void;
  rebuild: () => void;
  runInBatch: <T>(fn: () => T) => T;
  remove: (id: string) => void;
  reindex: (input: string | FriendContext) => void;
};

export function createSortedFriends(friends: ReadonlyMap<string, FriendContext>, getSortMethods: () => readonly string[]): SortedFriends {
  const list = shallowRef<FriendContext[]>([]);
  const indexById = new Map<string, number>();
  let batchDepth = 0;
  let isRebuildPending = false;

  function syncIndexMap(items: readonly FriendContext[], startIndex = 0): void {
    for (let i = startIndex; i < items.length; i++) {
      const item = items[i];
      if (item) {
        indexById.set(item.id, i);
      }
    }
  }

  function getComparator(): (a: unknown, b: unknown) => number {
    return getFriendsSortFunction(getSortMethods());
  }

  function rebuild(): void {
    const next = Array.from(friends.values()).sort(getComparator());
    indexById.clear();
    syncIndexMap(next);
    list.value = next;
    isRebuildPending = false;
  }

  function reset(): void {
    indexById.clear();
    list.value = [];
    isRebuildPending = false;
  }

  function beginBatch(): void {
    batchDepth += 1;
  }

  function endBatch(): void {
    if (batchDepth === 0) {
      return;
    }
    batchDepth -= 1;
    if (batchDepth === 0 && isRebuildPending) {
      rebuild();
    }
  }

  function runInBatch<T>(fn: () => T): T {
    beginBatch();
    try {
      return fn();
    } finally {
      endBatch();
    }
  }

  function remove(id: string): void {
    if (batchDepth > 0) {
      isRebuildPending = true;
      return;
    }
    const index = indexById.get(id);
    if (index === undefined) {
      return;
    }
    const next = list.value.slice();
    next.splice(index, 1);
    indexById.delete(id);
    syncIndexMap(next, index);
    list.value = next;
  }

  function reindex(input: string | FriendContext): void {
    const ctx = typeof input === "string" ? friends.get(input) : input;
    if (!ctx) {
      return;
    }
    if (batchDepth > 0) {
      isRebuildPending = true;
      return;
    }
    const compare = getComparator();
    const current = list.value;
    const existingIndex = indexById.get(ctx.id) ?? -1;
    if (existingIndex !== -1) {
      const prev = existingIndex > 0 ? current[existingIndex - 1] : undefined;
      const nextItem = existingIndex + 1 < current.length ? current[existingIndex + 1] : undefined;
      const isAfterPrev = prev === undefined || compare(prev, ctx) <= 0;
      const isBeforeNext = nextItem === undefined || compare(ctx, nextItem) <= 0;
      if (isAfterPrev && isBeforeNext) {
        return;
      }
    }
    const next = current.slice();
    if (existingIndex !== -1) {
      next.splice(existingIndex, 1);
    }
    let low = 0;
    let high = next.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (compare(next[mid], ctx) <= 0) {
        low = mid + 1;
      } else {
        high = mid;
      }
    }
    next.splice(low, 0, ctx);
    const dirtyStart = existingIndex === -1 ? low : Math.min(existingIndex, low);
    syncIndexMap(next, dirtyStart);
    list.value = next;
  }

  return { list, reset, rebuild, runInBatch, remove, reindex };
}
