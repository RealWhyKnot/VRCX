import { describe, expect, test } from "vitest";

import { createGameLogEntityFilters } from "../../src/stores/gameLog/entity-filters";

function createFilters() {
  const cachedUsers = new Map([["usr_cached", { displayName: "CachedUser" }]]);
  const cachedGroups = new Map([["grp_cached", { name: "CachedGroup" }]]);
  return createGameLogEntityFilters({ cachedUsers, cachedGroups });
}

describe("createGameLogEntityFilters", () => {
  test("displays explicit names for usr_ and grp_ IDs while preserving exact IDs for queries", () => {
    const filters = createFilters();

    filters.applyEntityFilter("creator", "usr_owner", "Sheepa");
    filters.applyEntityFilter("participant", "grp_party", "Party Club");

    expect(filters.creator.value).toBe("usr_owner");
    expect(filters.entityCreatorDisplay.value).toBe("Sheepa");
    expect(filters.participant.value).toBe("grp_party");
    expect(filters.entityParticipantDisplay.value).toBe("Party Club");
  });

  test("resolves omitted names from cached users and groups and falls back to the ID when uncached", () => {
    const filters = createFilters();

    filters.applyEntityFilter("creator", "grp_cached");
    filters.applyEntityFilter("participant", "usr_cached");
    expect(filters.creator.value).toBe("grp_cached");
    expect(filters.entityCreatorDisplay.value).toBe("CachedGroup");
    expect(filters.participant.value).toBe("usr_cached");
    expect(filters.entityParticipantDisplay.value).toBe("CachedUser");

    filters.applyEntityFilter("creator", "usr_unknown");
    expect(filters.creator.value).toBe("usr_unknown");
    expect(filters.entityCreatorDisplay.value).toBe("usr_unknown");
  });

  test("clears hidden ID overrides immediately when the user types or clears input", () => {
    const filters = createFilters();

    filters.applyEntityFilter("creator", "usr_owner", "Sheepa");
    expect(filters.entityCreatorDisplay.value).toBe("Sheepa");

    filters.setEntityFilterInput("creator", "Sheep");
    expect(filters.creator.value).toBe("Sheep");
    expect(filters.entityCreatorDisplay.value).toBe("Sheep");
    expect(filters.entityCreatorLabel.value).toBe("");

    filters.applyEntityFilter("participant", "usr_cached");
    filters.setEntityFilterInput("participant", "");
    expect(filters.participant.value).toBe("");
    expect(filters.entityParticipantDisplay.value).toBe("");
    expect(filters.entityParticipantLabel.value).toBe("");
  });

  test("clears all values and labels together and tracks applied sightings route keys", () => {
    const filters = createFilters();

    filters.applyEntityFilter("creator", "usr_owner", "Sheepa");
    filters.applyEntityFilter("participant", "usr_cached");
    filters.clearEntityFilters();
    expect(filters.creator.value).toBe("");
    expect(filters.participant.value).toBe("");
    expect(filters.entityCreatorDisplay.value).toBe("");
    expect(filters.entityParticipantDisplay.value).toBe("");

    expect(filters.isSightingsRouteApplied("key-1")).toBe(false);
    filters.markSightingsRouteApplied("key-1");
    expect(filters.isSightingsRouteApplied("key-1")).toBe(true);
    expect(filters.isSightingsRouteApplied("key-2")).toBe(false);
    filters.resetAppliedSightingsRoute();
    expect(filters.isSightingsRouteApplied("key-1")).toBe(false);

    filters.markSightingsRouteApplied("key-1");
    filters.setEntityFilterInput("creator", "Sheep");
    expect(filters.isSightingsRouteApplied("key-1")).toBe(false);

    filters.markSightingsRouteApplied("key-1");
    filters.applyEntityFilter("creator", "usr_owner", "Sheepa");
    expect(filters.isSightingsRouteApplied("key-1")).toBe(false);

    filters.markSightingsRouteApplied("key-1");
    filters.clearLabel("creator");
    expect(filters.isSightingsRouteApplied("key-1")).toBe(false);

    filters.markSightingsRouteApplied("key-1");
    filters.clearEntityFilters();
    expect(filters.isSightingsRouteApplied("key-1")).toBe(false);
  });
});
