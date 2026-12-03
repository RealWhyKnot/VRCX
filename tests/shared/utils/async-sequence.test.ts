import { describe, expect, test } from "vitest";

import { createLatestRequestGuard } from "../../../src/shared/utils/async-sequence";

function setLoading(target: { value: boolean }) {
  return (isLoading: boolean) => {
    target.value = isLoading;
  };
}

function deferred<TValue>() {
  let resolve: (value: TValue) => void = () => undefined;
  let reject: (reason: unknown) => void = () => undefined;
  const promise = new Promise<TValue>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

describe("createLatestRequestGuard", () => {
  test("only the newest id is current", () => {
    const guard = createLatestRequestGuard();
    const first = guard.next();
    const second = guard.next();
    expect(guard.isCurrent(first)).toBe(false);
    expect(guard.isCurrent(second)).toBe(true);
    guard.invalidate();
    expect(guard.isCurrent(second)).toBe(false);
  });

  test("stale results resolve undefined and keep loading for the latest request", async () => {
    const guard = createLatestRequestGuard();
    const loading = { value: false };
    const slow = deferred<string>();
    const fast = deferred<string>();
    const first = guard.runLatest(setLoading(loading), () => slow.promise);
    const second = guard.runLatest(setLoading(loading), () => fast.promise);
    expect(loading.value).toBe(true);
    slow.resolve("old");
    await expect(first).resolves.toBeUndefined();
    expect(loading.value).toBe(true);
    fast.resolve("new");
    await expect(second).resolves.toBe("new");
    expect(loading.value).toBe(false);
  });

  test("a rejected latest request clears loading and rethrows", async () => {
    const guard = createLatestRequestGuard();
    const loading = { value: false };
    const failure = new Error("boom");
    await expect(guard.runLatest(setLoading(loading), () => Promise.reject(failure))).rejects.toBe(failure);
    expect(loading.value).toBe(false);
  });

  test("invalidate leaves loading untouched for the caller to reset", async () => {
    const guard = createLatestRequestGuard();
    const loading = { value: false };
    const pending = deferred<number>();
    const run = guard.runLatest(setLoading(loading), () => pending.promise);
    guard.invalidate();
    loading.value = false;
    pending.resolve(1);
    await expect(run).resolves.toBeUndefined();
    expect(loading.value).toBe(false);
  });

  test("task receives a live isCurrent check", async () => {
    const guard = createLatestRequestGuard();
    const gate = deferred<undefined>();
    const seen: boolean[] = [];
    const run = guard.runLatest(null, async (isCurrent) => {
      seen.push(isCurrent());
      await gate.promise;
      seen.push(isCurrent());
    });
    guard.next();
    gate.resolve(undefined);
    await run;
    expect(seen).toEqual([true, false]);
  });

  test("loading always ends false after any interleaving settles", async () => {
    for (let seed = 0; seed < 64; seed += 1) {
      const guard = createLatestRequestGuard();
      const loading = { value: false };
      const pending = Array.from({ length: 4 }, () => deferred<number>());
      const runs = pending.map((entry) =>
        guard
          .runLatest(setLoading(loading), () => entry.promise)
          .catch((error: unknown) => {
            expect(error).toBeInstanceOf(Error);
            return undefined;
          })
      );
      const order = pending.map((_, index) => index).sort((left, right) => ((seed >> left) & 1) - ((seed >> right) & 1));
      for (const index of order) {
        if ((seed + index) % 3 === 0) {
          pending[index]?.reject(new Error("fail"));
        } else {
          pending[index]?.resolve(index);
        }
        await Promise.resolve();
      }
      const results = await Promise.all(runs);
      expect(loading.value).toBe(false);
      expect(results.slice(0, -1).every((value) => value === undefined)).toBe(true);
    }
  });
});
