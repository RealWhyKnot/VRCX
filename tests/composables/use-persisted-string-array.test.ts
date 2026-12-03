import { describe, expect, test, vi } from "vitest";

vi.mock("../../src/services/config", () => ({
  configRepository: {
    getString: vi.fn(() => Promise.resolve("[]")),
    setString: vi.fn(() => Promise.resolve()),
  },
}));

import { hasSameStrings, toStringList, usePersistedStringArray } from "../../src/composables/use-persisted-string-array";
import type { StringArrayStorage } from "../../src/composables/use-persisted-string-array";

function memoryStorage(initial: string | null, options: { isWriteFailing?: boolean } = {}) {
  const writes: string[] = [];
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const storage: StringArrayStorage = {
    getString: async () => {
      await gate;
      return initial;
    },
    setString: (_key, value) => {
      writes.push(value);
      return options.isWriteFailing ? Promise.reject(new Error("write failed")) : Promise.resolve();
    },
  };
  return { storage, writes, release };
}

describe("toStringList", () => {
  test.each([[null], [undefined], ["Friend"], [{}], [42]])("returns empty for non-array %j", (value) => {
    expect(toStringList(value)).toEqual([]);
  });

  test("drops non-strings, duplicates and values outside the allowed set", () => {
    expect(toStringList(["friend", 3, "Friend", "Bogus", "Unfriend"], ["Friend", "Unfriend"])).toEqual(["Friend", "Unfriend"]);
  });

  test("hasSameStrings compares order and content", () => {
    expect(hasSameStrings(["a", "b"], ["a", "b"])).toBe(true);
    expect(hasSameStrings(["a", "b"], ["b", "a"])).toBe(false);
    expect(hasSameStrings([], ["a"])).toBe(false);
  });
});

describe("usePersistedStringArray", () => {
  test("hydrates stored values and resolves ready", async () => {
    const { storage, release } = memoryStorage('["Friend","Nope"]');
    const filter = usePersistedStringArray("key", { storage, allowed: ["Friend", "Unfriend"] });
    expect(filter.isReady.value).toBe(false);
    expect(filter.values.value).toEqual([]);
    release();
    await filter.ready;
    expect(filter.isReady.value).toBe(true);
    expect(filter.values.value).toEqual(["Friend"]);
  });

  test.each([["not json"], ["{}"], ["null"], [null], [""]])("invalid stored value %j hydrates to empty", async (raw) => {
    const { storage, release } = memoryStorage(raw);
    const onError = vi.fn();
    const filter = usePersistedStringArray("key", { storage, onError });
    release();
    await filter.ready;
    expect(filter.values.value).toEqual([]);
    expect(filter.isReady.value).toBe(true);
    expect(onError).not.toHaveBeenCalled();
  });

  test("a change made before hydration wins", async () => {
    const { storage, release, writes } = memoryStorage('["Friend"]');
    const filter = usePersistedStringArray("key", { storage });
    expect(filter.set(["Unfriend"])).toBe(true);
    release();
    await filter.ready;
    expect(filter.values.value).toEqual(["Unfriend"]);
    expect(writes).toEqual(['["Unfriend"]']);
  });

  test("unchanged values keep the same array and skip writes", async () => {
    const { storage, release, writes } = memoryStorage('["a","b"]');
    const filter = usePersistedStringArray("key", { storage });
    release();
    await filter.ready;
    const before = filter.values.value;
    expect(filter.set(["a", "b"])).toBe(false);
    expect(filter.values.value).toBe(before);
    expect(writes).toEqual([]);
  });

  test("write failures are reported without throwing", async () => {
    const { storage, release } = memoryStorage("[]", { isWriteFailing: true });
    const onError = vi.fn();
    const filter = usePersistedStringArray("key", { storage, onError });
    release();
    await filter.ready;
    expect(filter.set(["a"])).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(filter.values.value).toEqual(["a"]);
  });

  test("read failures still resolve ready", async () => {
    const onError = vi.fn();
    const storage: StringArrayStorage = {
      getString: () => Promise.reject(new Error("read failed")),
      setString: () => Promise.resolve(),
    };
    const filter = usePersistedStringArray("key", { storage, onError });
    await filter.ready;
    expect(filter.isReady.value).toBe(true);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  test("storage that throws synchronously is reported without throwing", async () => {
    const onError = vi.fn();
    const storage: StringArrayStorage = {
      getString: () => {
        throw new Error("read failed");
      },
      setString: () => {
        throw new Error("write failed");
      },
    };
    const filter = usePersistedStringArray("key", { storage, onError });
    await filter.ready;
    expect(filter.set(["a"])).toBe(true);
    await Promise.resolve();
    expect(onError).toHaveBeenCalledTimes(2);
    expect(filter.values.value).toEqual(["a"]);
  });
});
