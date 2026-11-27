import { afterEach, expect, test, vi } from "vitest";

vi.mock("../../../src/services/sqlite.ts", () => ({
  sqliteService: { run: (call: Promise<void>) => call },
}));

import { friendLogHistory } from "../../../src/services/database/friend-log-history";

afterEach(() => vi.unstubAllGlobals());

test("waits for committed live rows before refreshing a history page", async () => {
  const write = Promise.withResolvers<undefined>();
  vi.stubGlobal("DatabaseApi", { AddFriendLogHistory: () => write.promise });
  friendLogHistory.addFriendLogHistory({
    created_at: "2026-11-20T00:00:00Z",
    type: "Friend",
    userId: "usr_one",
    displayName: "One",
  });
  let isComplete = false;
  const reload = friendLogHistory.waitForFriendLogHistoryWrites().then(() => {
    isComplete = true;
  });
  await Promise.resolve();
  expect(isComplete).toBe(false);
  write.resolve(undefined);
  await reload;
  expect(isComplete).toBe(true);
});

test("waits for all queued writes to settle after staggered failures", async () => {
  using errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const firstWrite = Promise.withResolvers<undefined>();
  const secondWrite = Promise.withResolvers<undefined>();
  const entry = { created_at: "2026-11-20T00:00:00Z", type: "Friend", userId: "usr_one", displayName: "One" };
  vi.stubGlobal("DatabaseApi", {
    AddFriendLogHistory: () => firstWrite.promise,
    AddFriendLogHistoryArray: () => secondWrite.promise,
  });
  friendLogHistory.addFriendLogHistory(entry);
  friendLogHistory.addFriendLogHistoryArray([entry]);

  const writes = friendLogHistory.waitForFriendLogHistoryWrites();
  const settled = vi.fn();
  const observed = writes.then(settled, settled);
  const firstError = new Error("Single Friend Log write failed");
  firstWrite.reject(firstError);
  await vi.waitFor(() => expect(errorLog).toHaveBeenCalledExactlyOnceWith(firstError));
  const settlementsBeforeSecondWrite = settled.mock.calls.length;

  const secondError = new Error("Bulk Friend Log write failed");
  secondWrite.reject(secondError);
  await observed;
  await vi.waitFor(() => expect(errorLog.mock.calls).toEqual([[firstError], [secondError]]));

  expect(settlementsBeforeSecondWrite).toBe(0);
  await expect(writes).resolves.toBeUndefined();
});

test("returns a deletion promise for the view to await", async () => {
  const write = Promise.withResolvers<undefined>();
  const remove = vi.fn(() => write.promise);
  vi.stubGlobal("DatabaseApi", { DeleteFriendLogHistoryById: remove });
  let isComplete = false;
  const deletion = friendLogHistory
    .deleteFriendLogHistory({
      rowId: 7,
      created_at: "2026-11-20T00:00:00Z",
      type: "Friend",
      userId: "usr_one",
    })
    .then(() => {
      isComplete = true;
    });
  expect(remove).toHaveBeenCalledWith(7);
  await Promise.resolve();
  expect(isComplete).toBe(false);
  write.resolve(undefined);
  await deletion;
  expect(isComplete).toBe(true);
});
