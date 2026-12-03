import { describe, expect, test } from "vitest";

import type { KnownUser } from "../../../src/shared/utils/instance-faces";
import {
  MAX_FILTER_LENGTH,
  MAX_SIGHTING_PEOPLE,
  asSightingSource,
  buildSightingPeople,
  createSightingThrottle,
  hasSightingFilters,
  isInstanceLocation,
  normalizeSightingDateRange,
  readSightingFilters,
  sightingFilterQuery,
  sightingSignature,
  splitList,
  splitPeople,
  type Sighting,
} from "../../../src/shared/utils/instance-sightings";

const MINUTE = 60 * 1000;

function icon(fileId: string): string {
  return `https://api.vrchat.cloud/api/1/file/${fileId}/1/file`;
}

function user(id: string, name: string, fileId: string, isFriend: boolean): KnownUser {
  return { id, name, iconUrl: fileId ? icon(fileId) : "", ownedIconUrls: [], location: "wrld_a:1", isFriend };
}

function sighting(location: string, ids: string[], creatorId = "usr_owner"): Sighting {
  return {
    location,
    worldId: "wrld_a",
    worldName: "Miami Beach",
    creatorId,
    creatorName: "",
    userCount: ids.length,
    capacity: 60,
    source: "discover",
    people: ids.map((id) => ({ userId: id, fileId: "", displayName: id, isFriend: false })),
  };
}

describe("isInstanceLocation", () => {
  test.each([
    ["wrld_a:85920~hidden(usr_1)", true],
    ["wrld_a", false],
    ["private", false],
    ["traveling", false],
    ["", false],
  ])("%s -> %s", (location, isInstance) => {
    expect(isInstanceLocation(location)).toBe(isInstance);
  });
});

describe("buildSightingPeople", () => {
  test("puts friends first, names known faces and keeps strangers by picture", () => {
    const known = user("usr_k", "Known", "file_k", false);
    const people = buildSightingPeople(
      [user("usr_f", "Friend", "file_f", true)],
      [icon("file_f"), icon("file_k"), icon("file_s"), "not a picture"],
      new Map([["file_k", known]])
    );
    expect(people).toEqual([
      { userId: "usr_f", fileId: "file_f", displayName: "Friend", isFriend: true },
      { userId: "usr_k", fileId: "file_k", displayName: "Known", isFriend: false },
      { userId: "", fileId: "file_s", displayName: "", isFriend: false },
    ]);
  });

  test("lists each person once", () => {
    const friend = user("usr_f", "Friend", "", true);
    const people = buildSightingPeople([friend, friend], [icon("file_s"), icon("file_s"), icon("file_g")], new Map([["file_g", friend]]));
    expect(people.map((person) => person.userId || person.fileId)).toEqual(["usr_f", "file_s"]);
  });

  test("stops at the limit when an instance lists thousands of pictures", () => {
    const urls = Array.from({ length: 5000 }, (_, position) => icon(`file_${String(position)}`));
    expect(buildSightingPeople([], urls, new Map())).toHaveLength(MAX_SIGHTING_PEOPLE);
  });
});

describe("sightingSignature", () => {
  test("ignores the order people are listed in", () => {
    expect(sightingSignature(sighting("wrld_a:1", ["usr_b", "usr_a"]))).toBe(sightingSignature(sighting("wrld_a:1", ["usr_a", "usr_b"])));
  });
});

describe("createSightingThrottle", () => {
  test("logs an instance once, again when its people change, and again after ten minutes", () => {
    const throttle = createSightingThrottle();
    const same = sighting("wrld_a:1", ["usr_a"]);
    expect(throttle.shouldLog(same, 0)).toBe(true);
    expect(throttle.shouldLog(same, 5 * MINUTE)).toBe(false);
    expect(throttle.shouldLog(sighting("wrld_a:1", ["usr_a", "usr_b"]), 30 * 1000)).toBe(false);
    expect(throttle.shouldLog(sighting("wrld_a:1", ["usr_a", "usr_b"]), 2 * MINUTE)).toBe(true);
    expect(throttle.shouldLog(sighting("wrld_a:1", ["usr_a", "usr_b"]), 11 * MINUTE)).toBe(false);
    expect(throttle.shouldLog(sighting("wrld_a:1", ["usr_a", "usr_b"]), 12 * MINUTE)).toBe(true);
  });

  test("tracks each instance on its own", () => {
    const throttle = createSightingThrottle();
    expect(throttle.shouldLog(sighting("wrld_a:1", ["usr_a"]), 0)).toBe(true);
    expect(throttle.shouldLog(sighting("wrld_a:2", ["usr_a"]), 0)).toBe(true);
  });

  test("skips places that are not instances and sightings with nothing to store", () => {
    const throttle = createSightingThrottle();
    expect(throttle.shouldLog(sighting("private", ["usr_a"]), 0)).toBe(false);
    expect(throttle.shouldLog(sighting("wrld_a:1", [], ""), 0)).toBe(false);
    expect(throttle.shouldLog(sighting("wrld_a:1", []), 0)).toBe(true);
  });

  test("keeps working after more instances than it remembers", () => {
    const throttle = createSightingThrottle();
    for (let position = 0; position < 2000; position += 1) {
      expect(throttle.shouldLog(sighting(`wrld_a:${String(position)}`, ["usr_a"]), 0)).toBe(true);
    }
    expect(throttle.shouldLog(sighting("wrld_a:1999", ["usr_a"]), 1000)).toBe(false);
    expect(throttle.shouldLog(sighting("wrld_a:0", ["usr_a"]), 1000)).toBe(true);
  });
});

describe("splitList and splitPeople", () => {
  test("splits joined lists and keeps empty slots aligned", () => {
    expect(splitList("usr_a\u001f\u001fusr_c")).toEqual(["usr_a", "", "usr_c"]);
    expect(splitList("")).toEqual([]);
  });

  test("reads friend flag, id and name and skips unnamed people", () => {
    const joined = ["1\u001eusr_a\u001eAnn", "0\u001e\u001eBob, Jr.", "0\u001eusr_c\u001e"].join("\u001f");
    expect(splitPeople(joined)).toEqual([
      { userId: "usr_a", displayName: "Ann", isFriend: true },
      { userId: "", displayName: "Bob, Jr.", isFriend: false },
    ]);
    expect(splitPeople("")).toEqual([]);
  });
});

describe("sighting filters", () => {
  test("reads the first text of each filter from a route query and trims it", () => {
    expect(
      readSightingFilters({
        query: [" beach ", "other"],
        creator: "usr_owner",
        participant: 7,
        source: "active",
        dateFrom: [" 2026-12-01 ", "2026-12-02"],
        dateTo: "2026-12-03T12:00:00.000Z",
      })
    ).toEqual({
      query: "beach",
      creator: "usr_owner",
      participant: "",
      source: "active",
      dateFrom: "2026-12-01",
      dateTo: "2026-12-03T12:00:00.000Z",
    });
  });

  test("caps long filters and drops unknown sources or invalid dates", () => {
    const filters = readSightingFilters({
      creator: "x".repeat(5000),
      source: "everywhere",
      dateFrom: "2026-02-30",
      dateTo: "not-a-date",
    });
    expect(filters.creator).toHaveLength(MAX_FILTER_LENGTH);
    expect(filters.source).toBe("");
    expect(filters.dateFrom).toBe("");
    expect(filters.dateTo).toBe("");
    expect(asSightingSource("applied")).toBe("applied");
  });

  test("builds a route query with only the filters that are set", () => {
    expect(sightingFilterQuery({ creator: " usr_owner ", participant: "", source: "", dateFrom: "2026-12-01", dateTo: " 2026-12-03 " })).toEqual({
      creator: "usr_owner",
      dateFrom: "2026-12-01",
      dateTo: "2026-12-03",
    });
    expect(hasSightingFilters({ query: " ", creator: "", participant: "", source: "", dateFrom: "", dateTo: "" })).toBe(false);
    expect(hasSightingFilters({ query: "", creator: "", participant: "Ann", source: "", dateFrom: "", dateTo: "" })).toBe(true);
    expect(hasSightingFilters({ query: "", creator: "", participant: "", source: "", dateFrom: "2026-12-01", dateTo: "" })).toBe(true);
    expect(hasSightingFilters({ query: "", creator: "", participant: "", source: "", dateFrom: "", dateTo: "2026-12-03" })).toBe(true);
  });

  test("normalizes YYYY-MM-DD bounds to local day UTC ISO strings, keeps ISO timestamps, and swaps reversed bounds", () => {
    expect(normalizeSightingDateRange("2026-12-01", "2026-12-03")).toEqual({
      dateFrom: new Date(2026, 11, 1, 0, 0, 0, 0).toISOString(),
      dateTo: new Date(2026, 11, 3, 23, 59, 59, 999).toISOString(),
    });
    expect(normalizeSightingDateRange("2026-12-05", "2026-12-01")).toEqual({
      dateFrom: new Date(2026, 11, 1, 0, 0, 0, 0).toISOString(),
      dateTo: new Date(2026, 11, 5, 23, 59, 59, 999).toISOString(),
    });
    expect(normalizeSightingDateRange("2026-12-05T10:00:00.000Z", "2026-12-01T10:00:00.000Z")).toEqual({
      dateFrom: "2026-12-01T10:00:00.000Z",
      dateTo: "2026-12-05T10:00:00.000Z",
    });
    expect(normalizeSightingDateRange("2026-02-29", "2026-12-03")).toEqual({
      dateFrom: "",
      dateTo: new Date(2026, 11, 3, 23, 59, 59, 999).toISOString(),
    });
  });
});
