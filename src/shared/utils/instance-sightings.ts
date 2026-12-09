import { extractFileId } from "./file-utils";
import type { KnownUser } from "./instance-faces";

const SIGHTING_REPEAT_MS = 10 * 60 * 1000;
const SIGHTING_MIN_GAP_MS = 60 * 1000;
const MAX_SIGHTING_PEOPLE = 80;
const MAX_TRACKED_LOCATIONS = 500;
const MAX_SIGHTING_ROWS = 1000;
const MAX_FILTER_LENGTH = 100;
const LIST_SEPARATOR = "\u001f";
const FIELD_SEPARATOR = "\u001e";
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_TIMESTAMP_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/i;

type SightedPerson = {
  userId: string;
  fileId: string;
  displayName: string;
  isFriend: boolean;
};

const SIGHTING_SOURCES = ["discover", "active", "applied"] as const;

type SightingSource = (typeof SIGHTING_SOURCES)[number];

type Sighting = {
  location: string;
  worldId: string;
  worldName: string;
  creatorId: string;
  creatorName: string;
  userCount: number;
  capacity: number;
  source: SightingSource;
  people: SightedPerson[];
};

type SightingPersonRef = {
  userId: string;
  displayName: string;
  isFriend: boolean;
};

type SightingRow = {
  id: string;
  at: string;
  location: string;
  worldName: string;
  creatorId: string;
  creatorName: string;
  userCount: number;
  capacity: number;
  people: SightingPersonRef[];
  peopleCount: number;
  unnamedCount: number;
  source: SightingSource | "";
};

type SightingFilters = {
  query: string;
  creator: string;
  participant: string;
  source: SightingSource | "";
  dateFrom: string;
  dateTo: string;
};

type ParsedSightingDate = { kind: "date"; year: number; month: number; day: number } | { kind: "iso"; ms: number; iso: string };

type PictureOwnerKind = "user" | "wearer" | "avatar" | "unknown" | "failed";

type SightingThrottle = {
  shouldLog: (sighting: Sighting, now: number) => boolean;
};

function isInstanceLocation(location: string): boolean {
  return location.startsWith("wrld_") && location.includes(":");
}

function buildSightingPeople(friendsHere: readonly KnownUser[], iconUrls: readonly string[], faceIndex: ReadonlyMap<string, KnownUser>): SightedPerson[] {
  const people: SightedPerson[] = [];
  const seenUsers = new Set<string>();
  const seenFiles = new Set<string>();
  const add = (person: SightedPerson) => {
    if (people.length >= MAX_SIGHTING_PEOPLE) {
      return;
    }
    if (person.userId ? seenUsers.has(person.userId) : seenFiles.has(person.fileId)) {
      return;
    }
    if (person.userId) {
      seenUsers.add(person.userId);
    }
    if (person.fileId) {
      seenFiles.add(person.fileId);
    }
    people.push(person);
  };
  for (const friend of friendsHere) {
    add({ userId: friend.id, fileId: extractFileId(friend.iconUrl), displayName: friend.name, isFriend: true });
  }
  for (const url of iconUrls) {
    const fileId = extractFileId(url);
    if (!fileId || seenFiles.has(fileId)) {
      continue;
    }
    const known = faceIndex.get(fileId);
    add(known ? { userId: known.id, fileId, displayName: known.name, isFriend: known.isFriend } : { userId: "", fileId, displayName: "", isFriend: false });
  }
  return people;
}

function mergeSightingPeople(people: readonly SightedPerson[], extra: readonly SightedPerson[]): SightedPerson[] {
  const merged = [...people];
  const seenUsers = new Set(people.map((person) => person.userId).filter(Boolean));
  for (const person of extra) {
    if (merged.length >= MAX_SIGHTING_PEOPLE) {
      break;
    }
    if (!person.userId || seenUsers.has(person.userId)) {
      continue;
    }
    seenUsers.add(person.userId);
    merged.push(person);
  }
  return merged;
}

function sightingSignature(sighting: Sighting): string {
  return sighting.people
    .map((person) => person.userId || person.fileId)
    .sort()
    .join(",");
}

function createSightingThrottle(): SightingThrottle {
  const logged = new Map<string, { at: number; signature: string }>();
  return {
    shouldLog(sighting, now) {
      if (!isInstanceLocation(sighting.location)) {
        return false;
      }
      if (sighting.people.length === 0 && !sighting.creatorId) {
        return false;
      }
      const signature = sightingSignature(sighting);
      const previous = logged.get(sighting.location);
      if (previous) {
        const age = now - previous.at;
        if (age < SIGHTING_MIN_GAP_MS || (age < SIGHTING_REPEAT_MS && previous.signature === signature)) {
          return false;
        }
        logged.delete(sighting.location);
      }
      if (logged.size >= MAX_TRACKED_LOCATIONS) {
        for (const key of logged.keys()) {
          logged.delete(key);
          break;
        }
      }
      logged.set(sighting.location, { at: now, signature });
      return true;
    },
  };
}

function splitList(joined: string): string[] {
  return joined ? joined.split(LIST_SEPARATOR) : [];
}

function splitPeople(joined: string): SightingPersonRef[] {
  const people: SightingPersonRef[] = [];
  for (const item of splitList(joined)) {
    const [flag = "", userId = "", ...rest] = item.split(FIELD_SEPARATOR);
    const displayName = rest.join(FIELD_SEPARATOR);
    if (displayName) {
      people.push({ userId, displayName, isFriend: flag === "1" });
    }
  }
  return people;
}

function asSightingSource(value: unknown): SightingSource | "" {
  return SIGHTING_SOURCES.find((source) => source === value) ?? "";
}

function firstText(value: unknown): string {
  const first: unknown = Array.isArray(value) ? value[0] : value;
  return typeof first === "string" ? first.trim().slice(0, MAX_FILTER_LENGTH) : "";
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function parseSightingDate(raw: unknown): ParsedSightingDate | null {
  if (typeof raw !== "string") {
    return null;
  }
  const text = raw.trim();
  if (!text) {
    return null;
  }
  const dateMatch = DATE_ONLY_RE.exec(text);
  if (dateMatch) {
    const year = Number(dateMatch[1]);
    const month = Number(dateMatch[2]);
    const day = Number(dateMatch[3]);
    return isValidCalendarDate(year, month, day) ? { kind: "date", year, month, day } : null;
  }
  const isoMatch = ISO_TIMESTAMP_RE.exec(text);
  if (!isoMatch) {
    return null;
  }
  const year = Number(isoMatch[1]);
  const month = Number(isoMatch[2]);
  const day = Number(isoMatch[3]);
  const hour = Number(isoMatch[4]);
  const minute = Number(isoMatch[5]);
  const second = Number(isoMatch[6] ?? "0");
  if (!isValidCalendarDate(year, month, day) || hour > 23 || minute > 59 || second > 59) {
    return null;
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return { kind: "iso", ms: parsed.getTime(), iso: parsed.toISOString() };
}

function sightingBoundMs(parsed: ParsedSightingDate, edge: "start" | "end"): number {
  if (parsed.kind === "iso") {
    return parsed.ms;
  }
  return edge === "start"
    ? new Date(parsed.year, parsed.month - 1, parsed.day, 0, 0, 0, 0).getTime()
    : new Date(parsed.year, parsed.month - 1, parsed.day, 23, 59, 59, 999).getTime();
}

function sightingBoundIso(parsed: ParsedSightingDate | null, edge: "start" | "end"): string {
  if (!parsed) {
    return "";
  }
  return parsed.kind === "iso" ? parsed.iso : new Date(sightingBoundMs(parsed, edge)).toISOString();
}

function asSightingDate(text: string): string {
  return parseSightingDate(text) ? text : "";
}

function normalizeSightingDateRange(dateFromRaw: unknown, dateToRaw: unknown): { dateFrom: string; dateTo: string } {
  let from = parseSightingDate(dateFromRaw);
  let to = parseSightingDate(dateToRaw);
  if (from && to && sightingBoundMs(from, "start") > sightingBoundMs(to, "end")) {
    [from, to] = [to, from];
  }
  return {
    dateFrom: sightingBoundIso(from, "start"),
    dateTo: sightingBoundIso(to, "end"),
  };
}

function readSightingFilters(query: Readonly<Record<string, unknown>>): SightingFilters {
  return {
    query: firstText(query["query"]),
    creator: firstText(query["creator"]),
    participant: firstText(query["participant"]),
    source: asSightingSource(firstText(query["source"])),
    dateFrom: asSightingDate(firstText(query["dateFrom"])),
    dateTo: asSightingDate(firstText(query["dateTo"])),
  };
}

function sightingFilterQuery(filters: Partial<SightingFilters>): Record<string, string> {
  const entries = (["query", "creator", "participant", "source", "dateFrom", "dateTo"] as const).map((key): [string, string] => [
    key,
    filters[key]?.trim() ?? "",
  ]);
  return Object.fromEntries(entries.filter(([, value]) => value));
}

function hasSightingFilters(filters: SightingFilters): boolean {
  return Object.keys(sightingFilterQuery(filters)).length > 0;
}

export {
  MAX_FILTER_LENGTH,
  MAX_SIGHTING_PEOPLE,
  MAX_SIGHTING_ROWS,
  SIGHTING_SOURCES,
  asSightingSource,
  buildSightingPeople,
  createSightingThrottle,
  hasSightingFilters,
  isInstanceLocation,
  mergeSightingPeople,
  normalizeSightingDateRange,
  readSightingFilters,
  sightingFilterQuery,
  sightingSignature,
  splitList,
  splitPeople,
};
export type { PictureOwnerKind, SightedPerson, Sighting, SightingFilters, SightingPersonRef, SightingRow, SightingSource, SightingThrottle };
