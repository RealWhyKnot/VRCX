import { describe, expect, test } from "vitest";

import { asWhereSeenKind, filterWhereSeen, pairFriends, parseSources, worldIdOf, type WhereSeenEntry } from "../../../src/shared/utils/where-seen";

function entry(overrides: Partial<WhereSeenEntry>): WhereSeenEntry {
  return {
    kind: "sighted",
    location: "wrld_a:1",
    worldId: "wrld_a",
    firstAt: "2026-11-10T10:00:00.000Z",
    lastAt: "2026-11-10T10:00:00.000Z",
    times: 1,
    worldName: "Miami Beach",
    creatorId: "",
    creatorName: "",
    sources: [],
    friends: [],
    hasDetails: false,
    ...overrides,
  };
}

describe("where seen helpers", () => {
  test("reads kinds and sources and ignores anything unknown", () => {
    expect(asWhereSeenKind("friend_gps")).toBe("friend_gps");
    expect(asWhereSeenKind("joined")).toBeNull();
    expect(parseSources("active,bogus,discover,active,")).toEqual(["active", "discover"]);
    expect(parseSources("")).toEqual([]);
  });

  test("takes the world id from a location", () => {
    expect(worldIdOf("wrld_a:1~private(usr_h)")).toBe("wrld_a");
    expect(worldIdOf("wrld_a")).toBe("wrld_a");
  });

  test("pairs friend ids with their names and falls back to the id", () => {
    expect(pairFriends(["usr_a", "usr_b", ""], ["Ann", "", "Ghost"])).toEqual([
      { userId: "usr_a", displayName: "Ann" },
      { userId: "usr_b", displayName: "usr_b" },
    ]);
    expect(pairFriends([], [])).toEqual([]);
  });

  test("filters by kind and by world, creator or friend text", () => {
    const entries = [
      entry({ kind: "visited", worldName: "Black Cat", creatorId: "usr_a", creatorName: "Ann" }),
      entry({ kind: "sighted", worldName: "Miami Beach", creatorId: "grp_b", creatorName: "Beach Club", friends: [{ userId: "usr_c", displayName: "Cora" }] }),
      entry({ kind: "hosted", worldName: "Rooftop" }),
    ];
    const names = (filter: Parameters<typeof filterWhereSeen>[1]) => filterWhereSeen(entries, filter).map((item) => item.worldName);
    expect(names({ kind: "sighted", text: "" })).toEqual(["Miami Beach"]);
    expect(names({ kind: "", text: "ann" })).toEqual(["Black Cat"]);
    expect(names({ kind: "", text: "club" })).toEqual(["Miami Beach"]);
    expect(names({ kind: "", text: "CORA" })).toEqual(["Miami Beach"]);
    expect(names({ kind: "", text: " roof " })).toEqual(["Rooftop"]);
    expect(names({ kind: "hosted", text: "ann" })).toEqual([]);
  });
});
