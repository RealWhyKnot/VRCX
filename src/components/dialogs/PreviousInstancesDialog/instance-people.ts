import type { InstancePerson } from "../../../services/database/sightings";
import type { InstancePlayerRow } from "./previous-instances-info-columns.tsx";

function mergeSpottedPeople(
  visited: readonly InstancePlayerRow[],
  spotted: readonly InstancePerson[],
  isFavorite: (userId: string) => boolean
): InstancePlayerRow[] {
  const userIds = new Set<string>();
  const namesWithoutId = new Set<string>();
  for (const row of visited) {
    if (row.userId) {
      userIds.add(row.userId);
    } else if (row.displayName) {
      namesWithoutId.add(row.displayName);
    }
  }
  const rows = [...visited];
  for (const person of spotted) {
    if (userIds.has(person.userId) || (person.displayName && namesWithoutId.has(person.displayName))) {
      continue;
    }
    rows.push({
      created_at: person.createdAt || null,
      displayName: person.displayName,
      userId: person.userId,
      time: 0,
      count: 0,
      timer: "",
      isFriend: person.isFriend,
      isFavorite: person.isFriend && isFavorite(person.userId),
      isSpotted: true,
    });
  }
  return rows;
}

export { mergeSpottedPeople };
