import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  routerPush: vi.fn<(to: unknown) => Promise<void>>(),
  closeMainDialog: vi.fn<() => void>(),
  setSessionsViewMode: vi.fn<(mode: string) => Promise<void>>(),
  resetAppliedSightingsRoute: vi.fn<() => void>(),
  logError: vi.fn<(err: unknown) => void>(),
}));

vi.mock("../../src/plugins/router", () => ({ router: { push: mocks.routerPush } }));
vi.mock("../../src/stores/ui", () => ({ useUiStore: () => ({ closeMainDialog: mocks.closeMainDialog }) }));
vi.mock("../../src/stores/gameLog", () => ({
  useGameLogStore: () => ({
    setSessionsViewMode: mocks.setSessionsViewMode,
    resetAppliedSightingsRoute: mocks.resetAppliedSightingsRoute,
  }),
}));
vi.mock("../../src/stores/vrcx-messages", () => ({ logError: mocks.logError }));

import { openInstanceLog } from "../../src/coordinators/instance-log-coordinator";

describe("openInstanceLog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.routerPush.mockResolvedValue();
    mocks.setSessionsViewMode.mockResolvedValue();
  });

  test("closes main dialog, switches to sightings, resets route dedupe, and forwards trimmed names", () => {
    openInstanceLog({ creator: "grp_owls", creatorName: "  Night Owls  ", participant: "usr_spot", participantName: "Spotty" });

    expect(mocks.resetAppliedSightingsRoute).toHaveBeenCalledTimes(1);
    expect(mocks.closeMainDialog).toHaveBeenCalledTimes(1);
    expect(mocks.setSessionsViewMode).toHaveBeenCalledWith("sightings");
    expect(mocks.routerPush).toHaveBeenCalledWith({
      name: "game-log",
      query: {
        creator: "grp_owls",
        creatorName: "Night Owls",
        participant: "usr_spot",
        participantName: "Spotty",
        view: "sightings",
      },
    });
  });

  test("omits blank creatorName and participantName from the route query", () => {
    openInstanceLog({ creator: "usr_solo", creatorName: "   ", participantName: "" });

    expect(mocks.routerPush).toHaveBeenCalledWith({
      name: "game-log",
      query: {
        creator: "usr_solo",
        view: "sightings",
      },
    });
  });
});
