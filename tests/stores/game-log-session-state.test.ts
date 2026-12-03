import { describe, expect, test, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";

import type { GameLogEntry, SessionLocation } from "../../src/stores/gameLog/types";

const mocks = vi.hoisted(() => ({
  getSessionsLocationSegments: vi.fn<(beforeId: number | null, limit: number) => Promise<SessionLocation[]>>(),
  getSessionsLocationSegmentsByAnchor: vi.fn<(sinceDate: string, limit: number) => Promise<SessionLocation[]>>(),
  searchSessionsLocationSegments:
    vi.fn<(beforeId: number | null, sinceDate: string, creator: string, participant: string, limit: number) => Promise<SessionLocation[]>>(),
  getSessionsEventsForSegments: vi.fn<(tags: string[], after: string, before: string) => Promise<GameLogEntry[]>>(),
}));

vi.mock("../../src/stores/gameLog/game-log-database", () => ({
  gameLogDatabase: {
    getSessionsLocationSegments: mocks.getSessionsLocationSegments,
    getSessionsLocationSegmentsByAnchor: mocks.getSessionsLocationSegmentsByAnchor,
    searchSessionsLocationSegments: mocks.searchSessionsLocationSegments,
    getSessionsEventsForSegments: mocks.getSessionsEventsForSegments,
  },
}));

import { createSessionsState } from "../../src/stores/gameLog/session-state";

function createState() {
  return createSessionsState({
    vrcxStore: { maxTableSize: 500, searchLimit: 100 },
    gameLogIsFriend: () => false,
    gameLogIsFavorite: () => false,
  });
}

const location: SessionLocation = {
  id: 7,
  created_at: "2026-11-20T00:00:00.000Z",
  location: "wrld_one:1",
  worldId: "wrld_one",
  worldName: "One",
  time: 0,
  groupName: "",
};

describe("game log sessions state", () => {
  test("a reset during a load drops the stale result and clears loading", async () => {
    const pending = Promise.withResolvers<SessionLocation[]>();
    mocks.getSessionsLocationSegments.mockReset().mockReturnValueOnce(pending.promise);
    mocks.getSessionsEventsForSegments.mockReset().mockResolvedValue([]);
    const state = createState();

    const load = state.loadSessionsSegments();
    expect(state.sessionsLoading.value).toBe(true);
    state.resetSessionsData();
    expect(state.sessionsLoading.value).toBe(false);

    pending.resolve([location]);
    await load;
    await flushPromises();

    expect(mocks.getSessionsEventsForSegments).not.toHaveBeenCalled();
    expect(state.sessionsSegments.value).toEqual([]);
    expect(state.sessionsLoading.value).toBe(false);
  });

  test("a stale load cannot clear loading for the newer load", async () => {
    const stale = Promise.withResolvers<SessionLocation[]>();
    const fresh = Promise.withResolvers<SessionLocation[]>();
    mocks.getSessionsLocationSegments.mockReset().mockReturnValueOnce(stale.promise).mockReturnValueOnce(fresh.promise);
    mocks.getSessionsEventsForSegments.mockReset().mockResolvedValue([]);
    const state = createState();

    const first = state.loadSessionsSegments();
    state.resetSessionsData();
    const second = state.loadSessionsSegments();
    stale.resolve([location]);
    await first;
    expect(state.sessionsLoading.value).toBe(true);

    fresh.resolve([]);
    await second;
    expect(state.sessionsLoading.value).toBe(false);
    expect(state.sessionsSegments.value).toEqual([]);
  });

  test("filters sessions by creator and participant via searchSessionsLocationSegments and clears back to default", async () => {
    mocks.searchSessionsLocationSegments.mockReset().mockResolvedValue([location]);
    mocks.getSessionsLocationSegments.mockReset().mockResolvedValue([]);
    mocks.getSessionsEventsForSegments.mockReset().mockResolvedValue([]);
    const state = createState();

    await state.setSessionsCreator("usr_host");
    expect(state.sessionsEntityFiltersActive.value).toBe(true);
    expect(mocks.searchSessionsLocationSegments).toHaveBeenCalledWith(null, "", "usr_host", "", 11);
    expect(state.sessionsSegments.value).toHaveLength(1);

    await state.setSessionsParticipant("Alice");
    expect(mocks.searchSessionsLocationSegments).toHaveBeenLastCalledWith(null, "", "usr_host", "Alice", 11);

    await state.clearSessionsEntityFilters();
    expect(state.sessionsEntityFiltersActive.value).toBe(false);
    expect(mocks.getSessionsLocationSegments).toHaveBeenCalledWith(null, 11);
  });
});
