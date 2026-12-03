import { describe, expect, test } from "vitest";

import { mergeSpottedPeople } from "../../../src/components/dialogs/PreviousInstancesDialog/instance-people";
import type { InstancePlayerRow } from "../../../src/components/dialogs/PreviousInstancesDialog/previous-instances-info-columns.tsx";

function visited(userId: string | null, displayName: string): InstancePlayerRow {
  return {
    created_at: "2026-11-12T10:00:00.000Z",
    displayName,
    userId,
    time: 60000,
    count: 1,
    timer: "1m",
    isFriend: false,
    isFavorite: false,
    isSpotted: false,
  };
}

describe("mergeSpottedPeople", () => {
  test("adds spotted people after the ones who were met and skips anyone already listed", () => {
    const rows = mergeSpottedPeople(
      [visited("usr_a", "Ann"), visited(null, "Bob")],
      [
        { userId: "usr_a", displayName: "Ann", isFriend: true, createdAt: "2026-11-12T09:00:00.000Z" },
        { userId: "usr_b", displayName: "Bob", isFriend: false, createdAt: "" },
        { userId: "usr_c", displayName: "Cora", isFriend: true, createdAt: "2026-11-12T11:00:00.000Z" },
        { userId: "usr_d", displayName: "Dee", isFriend: false, createdAt: "" },
      ],
      (userId) => userId === "usr_c" || userId === "usr_d"
    );
    expect(rows.map((row) => [row.displayName, row.isSpotted])).toEqual([
      ["Ann", false],
      ["Bob", false],
      ["Cora", true],
      ["Dee", true],
    ]);
    expect(rows[2]).toEqual({
      created_at: "2026-11-12T11:00:00.000Z",
      displayName: "Cora",
      userId: "usr_c",
      time: 0,
      count: 0,
      timer: "",
      isFriend: true,
      isFavorite: true,
      isSpotted: true,
    });
    expect(rows[3]?.created_at).toBeNull();
    expect(rows[3]?.isFavorite).toBe(false);
  });

  test("keeps a spotted person with a different userId even when a visited row has the same displayName", () => {
    const rows = mergeSpottedPeople(
      [visited("usr_a", "Ann"), visited(null, "Bob")],
      [
        { userId: "usr_other", displayName: "Ann", isFriend: false, createdAt: "2026-11-12T12:00:00.000Z" },
        { userId: "usr_b", displayName: "Bob", isFriend: false, createdAt: "2026-11-12T12:00:00.000Z" },
      ],
      () => false
    );
    expect(rows.map((row) => [row.userId, row.displayName, row.isSpotted])).toEqual([
      ["usr_a", "Ann", false],
      [null, "Bob", false],
      ["usr_other", "Ann", true],
    ]);
  });

  test("keeps the visited list unchanged when nobody else was spotted", () => {
    const list = [visited("usr_a", "Ann")];
    expect(mergeSpottedPeople(list, [], () => true)).toEqual(list);
  });
});
