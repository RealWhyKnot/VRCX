import { useKnownFaces } from "../composables/use-instance-faces";
import { database } from "../services/database";
import { extractFileId } from "../shared/utils/file-utils";
import type { DiscoveredInstance } from "../shared/utils/instance-discovery";
import type { InstanceFriendOccupant } from "../types/vrcx";
import { getGroupName } from "../shared/utils/group";
import {
  buildSightingPeople,
  createSightingThrottle,
  mergeSightingPeople,
  type PictureOwnerKind,
  type SightedPerson,
  type Sighting,
  type SightingSource,
} from "../shared/utils/instance-sightings";
import { useFriendStore } from "../stores/friend";
import { useGroupStore } from "../stores/group";
import { useLocationStore } from "../stores/location";
import { useUserStore } from "../stores/user";
import { logError } from "../stores/vrcx-messages";
import { lookUpPictureOwner, pictureOwnerName } from "./picture-owner-coordinator";

type SightedInstance = {
  location: string;
  worldId: string;
  worldName: string;
  ownerId: string;
  ownerName: string;
  userCount: number;
  capacity: number;
  iconUrls: readonly string[];
  players?: readonly SightedPerson[] | undefined;
};

const RESOLVE_DELAY_MS = 6 * 1000;
const RESOLVE_PAUSE_MS = 10 * 60 * 1000;
const RESOLVE_BATCH = 20;
const MAX_FAILURES_IN_A_ROW = 3;
const RETRY_FAILED_AFTER_MS = 24 * 60 * 60 * 1000;
const MAX_SAVED_OWNERS = 2000;

const throttle = createSightingThrottle();
let queue: string[] = [];
let isResolving = false;
let failuresInARow = 0;
let hasLoadedOwners = false;
let writes: Promise<void> = Promise.resolve();

function creatorName(instance: SightedInstance): string {
  if (instance.ownerName) {
    return instance.ownerName;
  }
  if (instance.ownerId.startsWith("grp_")) {
    return useGroupStore().cachedGroups.get(instance.ownerId)?.name ?? "";
  }
  return useUserStore().cachedUsers.get(instance.ownerId)?.displayName ?? "";
}

function toSighting(instance: SightedInstance, source: SightingSource): Sighting {
  const { faceIndex, friendsByLocation } = useKnownFaces();
  return {
    location: instance.location,
    worldId: instance.worldId,
    worldName: instance.worldName,
    creatorId: instance.ownerId,
    creatorName: creatorName(instance),
    userCount: instance.userCount,
    capacity: instance.capacity,
    source,
    people: mergeSightingPeople(
      buildSightingPeople(friendsByLocation.value.get(instance.location) ?? [], instance.iconUrls, faceIndex.value),
      instance.players ?? []
    ),
  };
}

async function saveOwner(fileId: string, kind: PictureOwnerKind, userId: string, displayName: string): Promise<void> {
  await database.savePictureOwner(fileId, kind, userId, displayName, new Date().toJSON());
}

async function resolvePicture(fileId: string): Promise<void> {
  const { owner, isAvatarWearer } = await lookUpPictureOwner(fileId);
  if (owner.kind !== "user") {
    await saveOwner(fileId, owner.kind, "", "");
    return;
  }
  const name = await pictureOwnerName(owner.userId);
  useKnownFaces().owners.set(fileId, { kind: "user", userId: owner.userId, name });
  await saveOwner(fileId, isAvatarWearer ? "wearer" : "user", owner.userId, name);
}

async function resolveNext(): Promise<void> {
  if (queue.length === 0) {
    queue = await database.getUnresolvedSightingPictures(new Date(Date.now() - RETRY_FAILED_AFTER_MS).toJSON(), RESOLVE_BATCH);
  }
  const fileId = queue.shift();
  if (fileId === undefined) {
    isResolving = false;
    return;
  }
  let delay = RESOLVE_DELAY_MS;
  try {
    await resolvePicture(fileId);
    failuresInARow = 0;
  } catch (err) {
    logError(err);
    failuresInARow += 1;
    await saveOwner(fileId, "failed", "", "");
    if (failuresInARow >= MAX_FAILURES_IN_A_ROW) {
      failuresInARow = 0;
      queue = [];
      delay = RESOLVE_PAUSE_MS;
    }
  }
  scheduleNext(delay);
}

function scheduleNext(delay: number): void {
  setTimeout(() => {
    void resolveNext().catch((err: unknown) => {
      isResolving = false;
      logError(err);
    });
  }, delay);
}

function startResolving(): void {
  if (isResolving) {
    return;
  }
  isResolving = true;
  scheduleNext(RESOLVE_DELAY_MS);
}

async function loadSavedOwners(): Promise<void> {
  if (hasLoadedOwners) {
    return;
  }
  hasLoadedOwners = true;
  const { owners } = useKnownFaces();
  for (const saved of await database.getPictureOwners(MAX_SAVED_OWNERS)) {
    if (owners.has(saved.fileId)) {
      continue;
    }
    if (saved.kind === "avatar") {
      owners.set(saved.fileId, { kind: "avatar" });
    } else if (saved.userId) {
      owners.set(saved.fileId, { kind: "user", userId: saved.userId, name: saved.displayName });
    }
  }
}

async function withCreatorName(sighting: Sighting): Promise<Sighting> {
  if (sighting.creatorName || !sighting.creatorId.startsWith("grp_")) {
    return sighting;
  }
  return { ...sighting, creatorName: await getGroupName(sighting.creatorId) };
}

export function recordSighting(instance: SightedInstance, source: SightingSource): void {
  const sighting = toSighting(instance, source);
  if (!throttle.shouldLog(sighting, Date.now())) {
    return;
  }
  const createdAt = new Date().toJSON();
  writes = writes
    .then(() => withCreatorName(sighting))
    .then((named) => database.addInstanceSighting(named, createdAt))
    .then(loadSavedOwners)
    .then(startResolving)
    .catch(logError);
}

function friendOccupantPeople(occupants: readonly InstanceFriendOccupant[] | undefined): SightedPerson[] {
  if (!occupants?.length) {
    return [];
  }
  return occupants
    .filter((occupant) => occupant.id && occupant.displayName)
    .map((occupant) => ({
      userId: occupant.id,
      fileId: extractFileId(occupant.iconUrl),
      displayName: occupant.displayName,
      isFriend: true,
    }));
}

export function recordDiscoveredSightings(instances: readonly DiscoveredInstance[], source: "discover" | "active"): void {
  for (const instance of instances) {
    recordSighting(
      {
        location: instance.location,
        worldId: instance.worldId,
        worldName: instance.worldName,
        ownerId: instance.ownerId,
        ownerName: instance.ownerName,
        userCount: instance.userCount,
        capacity: instance.capacity,
        iconUrls: [...instance.friendIconUrls, ...instance.userIconUrls],
        players: friendOccupantPeople(instance.friendOccupants),
      },
      source
    );
  }
}

type AppliedInstance = {
  location: string;
  worldId?: string | undefined;
  ownerId?: string | null | undefined;
  userCount?: number | undefined;
  n_users?: number | undefined;
  capacity?: number | undefined;
  friendIcons?: readonly string[] | undefined;
  friendOccupants?: readonly InstanceFriendOccupant[] | undefined;
  userIcons?: readonly string[] | undefined;
  world: { name?: string | undefined };
};

function playersHere(location: string): SightedPerson[] {
  const { lastLocation } = useLocationStore();
  if (!location || lastLocation.location !== location) {
    return [];
  }
  const selfId = useUserStore().currentUser.id;
  const { friends } = useFriendStore();
  const players: SightedPerson[] = [];
  for (const player of lastLocation.playerList.values()) {
    if (player.userId && player.userId !== selfId && player.displayName) {
      players.push({ userId: player.userId, fileId: "", displayName: player.displayName, isFriend: friends.has(player.userId) });
    }
  }
  return players.sort((left, right) => Number(right.isFriend) - Number(left.isFriend));
}

export function recordAppliedInstance(instance: AppliedInstance): void {
  recordSighting(
    {
      location: instance.location,
      worldId: instance.worldId ?? "",
      worldName: instance.world.name ?? "",
      ownerId: instance.ownerId ?? "",
      ownerName: "",
      userCount: instance.userCount ?? instance.n_users ?? 0,
      capacity: instance.capacity ?? 0,
      iconUrls: [...(instance.friendIcons ?? []), ...(instance.userIcons ?? [])],
      players: mergeSightingPeople(playersHere(instance.location), friendOccupantPeople(instance.friendOccupants)),
    },
    "applied"
  );
}

export type { SightedInstance };
