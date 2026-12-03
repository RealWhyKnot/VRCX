import { cellNumber, cellText } from "./cells.ts";

import { sqliteService } from "../sqlite.ts";
import { MAX_SIGHTING_ROWS, asSightingSource, normalizeSightingDateRange, splitNames } from "../../shared/utils/instance-sightings.ts";
import type { PictureOwnerKind, Sighting, SightingFilters, SightingRow } from "../../shared/utils/instance-sightings.ts";
import { MAX_INSIGHTS, MAX_WHERE_SEEN_PER_KIND, asWhereSeenKind, parseSources, worldIdOf } from "../../shared/utils/where-seen.ts";
import type { SeenWithPerson, WhereSeenEntry } from "../../shared/utils/where-seen.ts";

type SavedPictureOwner = {
  fileId: string;
  kind: string;
  userId: string;
  displayName: string;
};

type SightingSummary = {
  spottedAt: string;
  spottedLocation: string;
  spottedWorldName: string;
  hostedCount: number;
  lastHostedAt: string;
};

type LocationSightingSummary = {
  count: number;
  peakUsers: number;
  capacity: number;
  lastAt: string;
};

type WorldSightingSummary = {
  count: number;
  typicalUsers: number;
  peakUsers: number;
  instanceCount: number;
};

async function firstRow(call: Promise<string>): Promise<unknown[]> {
  const rows = await sqliteService.rows(call);
  return rows[0] ?? [];
}

async function getSightingSummary(id: string): Promise<SightingSummary> {
  const row = await firstRow(DatabaseApi.GetSightingSummary(id));
  return {
    spottedAt: cellText(row[0]) ?? "",
    spottedLocation: cellText(row[1]) ?? "",
    spottedWorldName: cellText(row[2]) ?? "",
    hostedCount: cellNumber(row[3]) ?? 0,
    lastHostedAt: cellText(row[4]) ?? "",
  };
}

async function getLocationSightingSummary(location: string): Promise<LocationSightingSummary> {
  const row = await firstRow(DatabaseApi.GetLocationSightingSummary(location));
  return {
    count: cellNumber(row[0]) ?? 0,
    peakUsers: cellNumber(row[1]) ?? 0,
    capacity: cellNumber(row[2]) ?? 0,
    lastAt: cellText(row[3]) ?? "",
  };
}

async function getWorldSightingSummary(worldId: string): Promise<WorldSightingSummary> {
  const row = await firstRow(DatabaseApi.GetWorldSightingSummary(worldId));
  return {
    count: cellNumber(row[0]) ?? 0,
    typicalUsers: cellNumber(row[1]) ?? 0,
    peakUsers: cellNumber(row[2]) ?? 0,
    instanceCount: cellNumber(row[3]) ?? 0,
  };
}

async function addInstanceSighting(sighting: Sighting, createdAt: string): Promise<void> {
  await sqliteService.run(
    DatabaseApi.AddInstanceSighting(
      createdAt,
      sighting.location,
      sighting.worldId,
      sighting.worldName,
      sighting.creatorId,
      sighting.creatorName,
      sighting.userCount,
      sighting.capacity,
      sighting.source,
      sighting.people.map((person) => person.userId),
      sighting.people.map((person) => person.fileId),
      sighting.people.map((person) => person.displayName),
      sighting.people.map((person) => (person.isFriend ? "1" : "0"))
    )
  );
}

async function searchInstanceSightings(filters: SightingFilters): Promise<SightingRow[]> {
  const { dateFrom, dateTo } = normalizeSightingDateRange(filters.dateFrom, filters.dateTo);
  const rows = await sqliteService.rows(
    DatabaseApi.SearchInstanceSightings(filters.query, filters.creator, filters.participant, filters.source, dateFrom, dateTo, MAX_SIGHTING_ROWS, 0)
  );
  const sightings: SightingRow[] = [];
  for (const row of rows) {
    const id = cellNumber(row[0]);
    const at = cellText(row[1]);
    const location = cellText(row[2]);
    if (id === null || !at || !location) {
      continue;
    }
    const worldName = cellText(row[3]) ?? "";
    const creatorName = cellText(row[5]) ?? "";
    const names = splitNames(cellText(row[8]) ?? "");
    const peopleCount = cellNumber(row[9]) ?? 0;
    sightings.push({
      id: String(id),
      at,
      location,
      worldName,
      creatorId: cellText(row[4]) ?? "",
      creatorName,
      userCount: cellNumber(row[6]) ?? 0,
      capacity: cellNumber(row[7]) ?? 0,
      names,
      peopleCount,
      unnamedCount: Math.max(0, peopleCount - names.length),
      source: asSightingSource(row[10]),
    });
  }
  return sightings;
}

async function getUserWhereSeen(userId: string): Promise<WhereSeenEntry[]> {
  const rows = await sqliteService.rows(DatabaseApi.GetUserWhereSeen(userId, MAX_WHERE_SEEN_PER_KIND));
  const entries: WhereSeenEntry[] = [];
  for (const row of rows) {
    const kind = asWhereSeenKind(row[0]);
    const location = cellText(row[1]);
    const lastAt = cellText(row[3]);
    if (!kind || !location || !lastAt) {
      continue;
    }
    entries.push({
      kind,
      location,
      worldId: worldIdOf(location),
      firstAt: cellText(row[2]) ?? lastAt,
      lastAt,
      times: cellNumber(row[4]) ?? 1,
      worldName: cellText(row[5]) ?? "",
      creatorId: cellText(row[6]) ?? "",
      creatorName: cellText(row[7]) ?? "",
      sources: parseSources(cellText(row[8]) ?? ""),
      mutuals: cellNumber(row[9]) ?? 0,
    });
  }
  return entries;
}

async function getUserSeenWith(userId: string, selfId: string): Promise<SeenWithPerson[]> {
  const rows = await sqliteService.rows(DatabaseApi.GetUserSeenWith(userId, selfId, MAX_INSIGHTS));
  const people: SeenWithPerson[] = [];
  for (const row of rows) {
    const id = cellText(row[0]);
    if (id) {
      people.push({ userId: id, displayName: cellText(row[1]) ?? "", places: cellNumber(row[2]) ?? 0, lastAt: cellText(row[3]) ?? "" });
    }
  }
  return people;
}

async function getUnresolvedSightingPictures(retryFailedBefore: string, limit: number): Promise<string[]> {
  const rows = await sqliteService.rows(DatabaseApi.GetUnresolvedSightingPictures(retryFailedBefore, limit));
  const fileIds: string[] = [];
  for (const row of rows) {
    const fileId = cellText(row[0]);
    if (fileId) {
      fileIds.push(fileId);
    }
  }
  return fileIds;
}

async function getPictureOwners(limit: number): Promise<SavedPictureOwner[]> {
  const rows = await sqliteService.rows(DatabaseApi.GetPictureOwners(limit));
  const owners: SavedPictureOwner[] = [];
  for (const row of rows) {
    const fileId = cellText(row[0]);
    const kind = cellText(row[1]);
    if (fileId && kind) {
      owners.push({ fileId, kind, userId: cellText(row[2]) ?? "", displayName: cellText(row[3]) ?? "" });
    }
  }
  return owners;
}

async function savePictureOwner(fileId: string, kind: PictureOwnerKind, userId: string, displayName: string, resolvedAt: string): Promise<void> {
  await sqliteService.run(DatabaseApi.SavePictureOwner(fileId, kind, userId, displayName, resolvedAt));
}

const sightings = {
  addInstanceSighting,
  searchInstanceSightings,
  getUserWhereSeen,
  getUserSeenWith,
  getSightingSummary,
  getLocationSightingSummary,
  getWorldSightingSummary,
  getUnresolvedSightingPictures,
  getPictureOwners,
  savePictureOwner,
};

export { sightings };
export type { LocationSightingSummary, SightingSummary, SavedPictureOwner, WorldSightingSummary };
