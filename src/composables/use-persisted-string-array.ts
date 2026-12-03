import { ref, shallowRef } from "vue";
import type { Ref } from "vue";

import { configRepository } from "../services/config";

export type StringArrayStorage = {
  getString(key: string, defaultValue: string): Promise<string | null>;
  setString(key: string, value: string): Promise<void>;
};

export type PersistedStringArrayOptions = {
  allowed?: readonly string[];
  storage?: StringArrayStorage;
  onError?: (error: unknown) => void;
};

export type PersistedStringArray = {
  values: Readonly<Ref<readonly string[]>>;
  isReady: Readonly<Ref<boolean>>;
  ready: Promise<void>;
  set: (next: unknown) => boolean;
};

function logPersistError(error: unknown): void {
  console.error("Persisted filter failed:", error);
}

export function hasSameStrings(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

export function toStringList(value: unknown, allowed?: readonly string[]): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const canonical = allowed ? new Map(allowed.map((item) => [item.toLowerCase(), item])) : null;
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") {
      continue;
    }
    const resolved = canonical ? canonical.get(item.toLowerCase()) : item;
    if (resolved !== undefined && !result.includes(resolved)) {
      result.push(resolved);
    }
  }
  return result;
}

function parseStored(raw: string | null): unknown {
  if (raw === null || raw === "") {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed;
  } catch {
    return [];
  }
}

function callStorage<TResult>(operation: () => Promise<TResult>): Promise<TResult> {
  try {
    return Promise.resolve(operation());
  } catch (error: unknown) {
    return Promise.reject(error instanceof Error ? error : new Error(String(error), { cause: error }));
  }
}

export function usePersistedStringArray(key: string, options: PersistedStringArrayOptions = {}): PersistedStringArray {
  const storage = options.storage ?? configRepository;
  const onError = options.onError ?? logPersistError;
  const values = shallowRef<readonly string[]>([]);
  const isReady = ref(false);
  let hasLocalChange = false;

  function set(next: unknown): boolean {
    hasLocalChange = true;
    const normalized = toStringList(next, options.allowed);
    if (hasSameStrings(normalized, values.value)) {
      return false;
    }
    values.value = normalized;
    const serialized = JSON.stringify(normalized);
    callStorage(() => storage.setString(key, serialized)).catch(onError);
    return true;
  }

  const ready = callStorage(() => storage.getString(key, "[]"))
    .then((raw) => {
      if (hasLocalChange) {
        return;
      }
      const normalized = toStringList(parseStored(raw), options.allowed);
      if (!hasSameStrings(normalized, values.value)) {
        values.value = normalized;
      }
    })
    .catch(onError)
    .finally(() => {
      isReady.value = true;
    });

  return { values, isReady, ready, set };
}
