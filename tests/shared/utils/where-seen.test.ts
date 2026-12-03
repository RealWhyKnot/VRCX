import { describe, expect, test } from "vitest";

import {
  asWhereSeenKind,
  countByKind,
  filterWhereSeen,
  frequentHosts,
  parseSources,
  worldIdOf,
  type WhereSeenEntry,
} from "../../../src/shared/utils/where-seen";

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
    mutuals: 0,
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

  test("ranks hosts by how many places they made and skips the user's own instances", () => {
    const hosts = frequentHosts([
      entry({ location: "wrld_a:1", creatorId: "usr_a", creatorName: "Ann", lastAt: "2026-11-01T00:00:00.000Z" }),
      entry({ kind: "visited", location: "wrld_a:1", creatorId: "usr_a", lastAt: "2026-11-02T00:00:00.000Z" }),
      entry({ location: "wrld_b:2", creatorId: "usr_b", creatorName: "Bob", lastAt: "2026-11-05T00:00:00.000Z" }),
      entry({ location: "wrld_c:3", creatorId: "usr_a", lastAt: "2026-11-03T00:00:00.000Z" }),
      entry({ kind: "hosted", location: "wrld_d:4", creatorId: "usr_self" }),
      entry({ location: "wrld_e:5" }),
    ]);
    expect(hosts).toEqual([
      { creatorId: "usr_a", creatorName: "Ann", places: 2, lastAt: "2026-11-03T00:00:00.000Z" },
      { creatorId: "usr_b", creatorName: "Bob", places: 1, lastAt: "2026-11-05T00:00:00.000Z" },
    ]);
  });

  test("keeps the host list short however many creators there are", () => {
    const entries = Array.from({ length: 500 }, (_, position) => entry({ location: `wrld_a:${String(position)}`, creatorId: `usr_${String(position)}` }));
    expect(frequentHosts(entries)).toHaveLength(6);
  });

  test("filters by kind, creator id or name and world text", () => {
    const entries = [
      entry({ kind: "visited", worldName: "Black Cat", creatorId: "usr_a", creatorName: "Ann" }),
      entry({ kind: "sighted", worldName: "Miami Beach", creatorId: "grp_b", creatorName: "Beach Club" }),
      entry({ kind: "hosted", worldName: "Rooftop" }),
    ];
    expect(filterWhereSeen(entries, { kind: "sighted", creator: "", text: "" }).map((item) => item.worldName)).toEqual(["Miami Beach"]);
    expect(filterWhereSeen(entries, { kind: "", creator: "USR_A", text: "" }).map((item) => item.worldName)).toEqual(["Black Cat"]);
    expect(filterWhereSeen(entries, { kind: "", creator: "club", text: "" }).map((item) => item.worldName)).toEqual(["Miami Beach"]);
    expect(filterWhereSeen(entries, { kind: "", creator: "", text: " roof " }).map((item) => item.worldName)).toEqual(["Rooftop"]);
    expect(filterWhereSeen(entries, { kind: "hosted", creator: "ann", text: "" })).toEqual([]);
  });

  test("counts each kind", () => {
    const counts = countByKind([entry({ kind: "visited" }), entry({ kind: "visited" }), entry({ kind: "hosted" })]);
    expect([...counts.entries()]).toEqual([
      ["visited", 2],
      ["hosted", 1],
    ]);
    expect(counts.get("sighted")).toBeUndefined();
  });
});
