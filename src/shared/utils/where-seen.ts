import { asSightingSource, type SightingSource } from "./instance-sightings";

const WHERE_SEEN_KINDS = ["visited", "sighted", "friend_gps", "hosted"] as const;
const MAX_WHERE_SEEN_PER_KIND = 300;

type WhereSeenKind = (typeof WHERE_SEEN_KINDS)[number];

type WhereSeenFriend = {
  userId: string;
  displayName: string;
};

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
  friends: WhereSeenFriend[];
  hasDetails: boolean;
};

type WhereSeenFilter = {
  kind: WhereSeenKind | "";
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

function pairFriends(ids: readonly string[], names: readonly string[]): WhereSeenFriend[] {
  const friends: WhereSeenFriend[] = [];
  ids.forEach((userId, index) => {
    const displayName = names[index] ?? "";
    if (userId) {
      friends.push({ userId, displayName: displayName || userId });
    }
  });
  return friends;
}

function worldIdOf(location: string): string {
  const colon = location.indexOf(":");
  return colon > 0 ? location.slice(0, colon) : location;
}

function filterWhereSeen(entries: readonly WhereSeenEntry[], filter: WhereSeenFilter): WhereSeenEntry[] {
  const text = filter.text.trim().toLowerCase();
  return entries.filter((entry) => {
    if (filter.kind && entry.kind !== filter.kind) {
      return false;
    }
    if (!text) {
      return true;
    }
    const values = [entry.worldName, entry.location, entry.creatorName, ...entry.friends.map((friend) => friend.displayName)];
    return values.some((value) => value.toLowerCase().includes(text));
  });
}

export { MAX_WHERE_SEEN_PER_KIND, WHERE_SEEN_KINDS, asWhereSeenKind, filterWhereSeen, pairFriends, parseSources, worldIdOf };
export type { WhereSeenEntry, WhereSeenFilter, WhereSeenFriend, WhereSeenKind };
