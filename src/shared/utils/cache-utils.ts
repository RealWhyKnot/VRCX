type CacheEntry<K, V> = { key: K; value: V };

type EvictOptions<K, V> = {
  sortFn?: (a: CacheEntry<K, V>, b: CacheEntry<K, V>) => number;
  logLabel?: string | undefined;
  targetSize?: number | undefined;
  onEvict?: ((value: V, key: K) => void) | undefined;
};

export function evictMapCache<K, V>(
  cache: Map<K, V>,
  maxSize: number,
  isRetainedFn: (value: V, key: K) => boolean,
  options: EvictOptions<K, V> = {}
): { deletedCount: number } {
  if (cache.size <= maxSize) {
    return { deletedCount: 0 };
  }

  const { sortFn, logLabel, targetSize, onEvict } = options;
  const effectiveTarget = targetSize === undefined ? maxSize : Math.max(0, Math.min(maxSize, targetSize));
  const overBy = cache.size - effectiveTarget;

  if (sortFn) {
    const removable: CacheEntry<K, V>[] = [];
    for (const [key, value] of cache) {
      if (isRetainedFn(value, key)) {
        continue;
      }
      removable.push({ key, value });
    }
    removable.sort(sortFn);
    const toDelete = Math.min(overBy, removable.length);
    for (let i = 0; i < toDelete; i++) {
      const entry = removable[i];
      if (!entry) {
        continue;
      }
      cache.delete(entry.key);
      onEvict?.(entry.value, entry.key);
    }
    if (logLabel) {
      console.log(`${logLabel}: Deleted ${toDelete}. Current cache size: ${cache.size}`);
    }
    return { deletedCount: toDelete };
  }

  let deletedCount = 0;
  const toEvict: CacheEntry<K, V>[] = [];
  for (const [key, value] of cache) {
    if (isRetainedFn(value, key)) {
      continue;
    }
    if (deletedCount >= overBy) {
      break;
    }
    toEvict.push({ key, value });
    deletedCount++;
  }
  for (const entry of toEvict) {
    cache.delete(entry.key);
    onEvict?.(entry.value, entry.key);
  }
  if (logLabel) {
    console.log(`${logLabel}: Deleted ${deletedCount}. Current cache size: ${cache.size}`);
  }
  return { deletedCount };
}
