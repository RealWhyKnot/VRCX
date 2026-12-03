import { asSightingSource, type SightingSource } from "./instance-sightings";

const WHERE_SEEN_KINDS = ["visited", "sighted", "friend_gps", "hosted"] as const;
const MAX_WHERE_SEEN_PER_KIND = 300;
const MAX_INSIGHTS = 6;

type WhereSeenKind = (typeof WHERE_SEEN_KINDS)[number];

type WhereSeenEntry = {
  kind: WhereSeenKind;
  location: string;
  worldId: string;
  firstAt: string;
  lastAt: string;
  times: number;
  worldName: string;
  creatorId: string;
  creatorName: string;
  sources: SightingSource[];
  mutuals: number;
};

type SeenWithPerson = {
  userId: string;
  displayName: string;
  places: number;
  lastAt: string;
};

type FrequentHost = {
  creatorId: string;
  creatorName: string;
  places: number;
  lastAt: string;
};

type WhereSeenFilter = {
  kind: WhereSeenKind | "";
  creator: string;
  text: string;
};

function asWhereSeenKind(value: unknown): WhereSeenKind | null {
  return WHERE_SEEN_KINDS.find((kind) => kind === value) ?? null;
}

function parseSources(joined: string): SightingSource[] {
  const sources: SightingSource[] = [];
  for (const part of joined.split(",")) {
    const source = asSightingSource(part);
    if (source && !sources.includes(source)) {
      sources.push(source);
    }
  }
  return sources;
}

function worldIdOf(location: string): string {
  const colon = location.indexOf(":");
  return colon > 0 ? location.slice(0, colon) : location;
}

function frequentHosts(entries: readonly WhereSeenEntry[], limit = MAX_INSIGHTS): FrequentHost[] {
  const hosts = new Map<string, FrequentHost & { locations: Set<string> }>();
  for (const entry of entries) {
    if (entry.kind === "hosted" || !entry.creatorId) {
      continue;
    }
    const host = hosts.get(entry.creatorId) ?? { creatorId: entry.creatorId, creatorName: "", places: 0, lastAt: "", locations: new Set<string>() };
    host.locations.add(entry.location);
    host.places = host.locations.size;
    host.creatorName ||= entry.creatorName;
    if (entry.lastAt > host.lastAt) {
      host.lastAt = entry.lastAt;
    }
    hosts.set(entry.creatorId, host);
  }
  return [...hosts.values()]
    .sort((left, right) => right.places - left.places || right.lastAt.localeCompare(left.lastAt))
    .slice(0, limit)
    .map(({ creatorId, creatorName, places, lastAt }) => ({ creatorId, creatorName, places, lastAt }));
}

function filterWhereSeen(entries: readonly WhereSeenEntry[], filter: WhereSeenFilter): WhereSeenEntry[] {
  const creator = filter.creator.trim().toLowerCase();
  const text = filter.text.trim().toLowerCase();
  return entries.filter((entry) => {
    if (filter.kind && entry.kind !== filter.kind) {
      return false;
    }
    if (creator && entry.creatorId.toLowerCase() !== creator && !entry.creatorName.toLowerCase().includes(creator)) {
      return false;
    }
    return !text || [entry.worldName, entry.location, entry.creatorName].some((value) => value.toLowerCase().includes(text));
  });
}

function countByKind(entries: readonly WhereSeenEntry[]): Map<WhereSeenKind, number> {
  const counts = new Map<WhereSeenKind, number>();
  for (const entry of entries) {
    counts.set(entry.kind, (counts.get(entry.kind) ?? 0) + 1);
  }
  return counts;
}

export { MAX_INSIGHTS, MAX_WHERE_SEEN_PER_KIND, WHERE_SEEN_KINDS, asWhereSeenKind, countByKind, filterWhereSeen, frequentHosts, parseSources, worldIdOf };
export type { FrequentHost, SeenWithPerson, WhereSeenEntry, WhereSeenFilter, WhereSeenKind };
