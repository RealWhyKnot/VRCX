import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  watchState: { isFriendsLoaded: false },
  playNotificationAlarm: vi.fn<() => Promise<void>>(),
  flashWindow: vi.fn<() => Promise<void>>(),
}));

vi.mock("../../../src/services/watch-state", () => ({
  watchState: mocks.watchState,
}));

vi.mock("../../../src/coordinators/memo-coordinator", () => ({
  getUserMemo: vi.fn().mockResolvedValue({ memo: "" }),
}));

import { createNotyPlayback, type NotyPlaybackDeps } from "../../../src/stores/notification/noty-playback";

function createPlayback() {
  const deps: NotyPlaybackDeps = {
    userStore: { currentUser: { status: "active", displayName: "Me" }, cachedUsers: new Map(), cachedUserIdsByDisplayName: new Map() },
    friendStore: { friends: new Map(), localFavoriteFriends: new Set() },
    gameStore: { isSteamVRRunning: false, isGameRunning: false, isGameNoVR: false, isHmdAfk: false },
    locationStore: { lastLocation: { date: 0 }, lastLocationDestinationTime: 0 },
    notificationsSettingsStore: {
      notificationTTSNickName: false,
      speak: vi.fn(),
      notificationTTS: "Never",
      desktopToast: "Never",
      afkDesktopToast: false,
      overlayToast: "Never",
      overlayNotifications: false,
      xsNotifications: false,
      ovrtHudNotifications: false,
      ovrtWristNotifications: false,
      imageNotifications: false,
      sharedFeedFilters: {
        noty: { "group.queueReady": "On", "group.invite": "On" },
        wrist: {},
        alarm: { "group.queueReady": "On", "group.invite": "On" },
      },
      playNotificationAlarm: mocks.playNotificationAlarm,
    },
    wristOverlaySettingsStore: { hidePrivateFromFeed: false },
    overlay: {
      notySaveImage: vi.fn(),
      displayXSNotification: vi.fn(),
      displayOvrtNotification: vi.fn(),
      displayDesktopToast: vi.fn(),
      displayOverlayNotification: vi.fn(),
    },
  };
  return createNotyPlayback(deps);
}

describe("noty-playback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.watchState.isFriendsLoaded = false;
    mocks.playNotificationAlarm.mockResolvedValue(undefined);
    mocks.flashWindow.mockResolvedValue(undefined);
    vi.stubGlobal("AppApi", { FlashWindow: mocks.flashWindow });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("plays group.queueReady alarm even before friends list finishes loading", () => {
    const playback = createPlayback();

    playback.queueNotificationNoty({
      type: "group.invite",
      message: "invite",
      created_at: new Date().toJSON(),
    });
    expect(mocks.playNotificationAlarm).not.toHaveBeenCalled();

    playback.queueNotificationNoty({
      type: "group.queueReady",
      message: "ready",
      created_at: new Date().toJSON(),
    });
    expect(mocks.playNotificationAlarm).toHaveBeenCalledTimes(1);
    expect(mocks.flashWindow).toHaveBeenCalledTimes(1);
  });
});
