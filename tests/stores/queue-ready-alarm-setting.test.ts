import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";

const mocks = vi.hoisted(() => ({
  getBool: vi.fn<(key: string, isFallback?: boolean | null) => Promise<boolean | null>>(),
  getInt: vi.fn<(key: string, fallback: number) => Promise<number>>(),
  getString: vi.fn<(key: string, fallback: string) => Promise<string>>(),
  setInt: vi.fn<(key: string, value: number) => Promise<void>>(),
  setString: vi.fn<(key: string, value: string) => Promise<void>>(),
  remove: vi.fn<(key: string) => Promise<void>>(),
  toastError: vi.fn<(msg: string) => void>(),
  openFileSelectorDialog: vi.fn<() => Promise<string>>(),
  getAudioBase64: vi.fn<(path: string) => Promise<string | null>>(),
}));

vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (key: string) => key }),
}));

vi.mock("vue-sonner", () => ({
  toast: { error: (msg: string) => mocks.toastError(msg) },
}));

vi.mock("../../src/stores/modal", () => ({
  useModalStore: () => ({}),
}));

vi.mock("../../src/stores/vr", () => ({
  useVrStore: () => ({}),
}));

vi.mock("../../src/services/config", () => ({
  configRepository: {
    getBool: (key: string, isFallback: boolean) => mocks.getBool(key, isFallback),
    getInt: (key: string, fallback: number) => mocks.getInt(key, fallback),
    getString: (key: string, fallback: string) => mocks.getString(key, fallback),
    setInt: (key: string, value: number) => mocks.setInt(key, value),
    setString: (key: string, value: string) => mocks.setString(key, value),
    remove: (key: string) => mocks.remove(key),
  },
}));

import { useNotificationsSettingsStore } from "../../src/stores/settings/notifications";

describe("notification alarm settings", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mocks.getBool.mockReset().mockImplementation((_key, isFallback = null) => Promise.resolve(isFallback));
    mocks.getInt.mockReset().mockImplementation((_key, fallback) => Promise.resolve(fallback));
    mocks.getString.mockReset().mockImplementation((_key, fallback) => Promise.resolve(fallback));
    mocks.setInt.mockReset().mockResolvedValue(undefined);
    mocks.setString.mockReset().mockResolvedValue(undefined);
    mocks.remove.mockReset().mockResolvedValue(undefined);
    mocks.toastError.mockReset();
    mocks.openFileSelectorDialog.mockReset().mockResolvedValue("");
    mocks.getAudioBase64.mockReset().mockResolvedValue(null);
    vi.stubGlobal("isHostLinux", false);
    vi.stubGlobal("AppApi", {
      OpenFileSelectorDialog: mocks.openFileSelectorDialog,
      GetAudioBase64: mocks.getAudioBase64,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test("migrates VRCX_queueReadyAlarm=true into sharedFeedFilters.alarm['group.queueReady']", async () => {
    const legacyFilters = JSON.stringify({
      noty: { "group.queueReady": "On" },
      wrist: { "group.queueReady": "On" },
    });
    mocks.getString.mockImplementation((key, fallback) => Promise.resolve(key === "sharedFeedFilters" ? legacyFilters : fallback));
    mocks.getBool.mockImplementation((key, isFallback = null) => Promise.resolve(key === "VRCX_queueReadyAlarm" ? true : isFallback));

    const store = useNotificationsSettingsStore();
    await vi.waitFor(() => {
      expect(mocks.remove).toHaveBeenCalledWith("VRCX_queueReadyAlarm");
    });

    expect(store.sharedFeedFilters.alarm?.["group.queueReady"]).toBe("On");
    expect(mocks.setString).toHaveBeenCalledWith("sharedFeedFilters", expect.stringContaining('"alarm"'));
  });

  test("migrates VRCX_queueReadyAlarm=true when sharedFeedFilters was never saved", async () => {
    mocks.getBool.mockImplementation((key, isFallback = null) => Promise.resolve(key === "VRCX_queueReadyAlarm" ? true : isFallback));

    const store = useNotificationsSettingsStore();
    await vi.waitFor(() => {
      expect(mocks.remove).toHaveBeenCalledWith("VRCX_queueReadyAlarm");
    });

    expect(store.sharedFeedFilters.alarm?.["group.queueReady"]).toBe("On");
    expect(mocks.setString).toHaveBeenCalledWith("sharedFeedFilters", expect.stringContaining('"group.queueReady":"On"'));
  });

  test("sets alarm volume immediately and debounces persistence", async () => {
    vi.useFakeTimers();
    const store = useNotificationsSettingsStore();
    store.setNotificationAlarmVolume(10);
    store.setNotificationAlarmVolume(25);
    store.setNotificationAlarmVolume(42);

    expect(store.notificationAlarmVolume).toBe(42);
    expect(mocks.setInt).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(300);
    expect(mocks.setInt).toHaveBeenCalledTimes(1);
    expect(mocks.setInt).toHaveBeenCalledWith("VRCX_notificationAlarmVolume", 42);
  });

  test("stopNotificationAlarm during audio load cancels playback", async () => {
    let resolveAudio: ((value: string | null) => void) | undefined;
    mocks.getAudioBase64.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveAudio = resolve;
        })
    );
    const audioMock = { volume: 1, currentTime: 0, onended: null, pause: vi.fn(), play: vi.fn(() => Promise.resolve()) };
    vi.stubGlobal(
      "Audio",
      vi.fn(function FakeAudio() {
        return audioMock;
      })
    );
    mocks.getString.mockImplementation((key, fallback) => Promise.resolve(key === "VRCX_notificationAlarmSound" ? "C:\\chime.mp3" : fallback));

    const store = useNotificationsSettingsStore();
    await vi.waitFor(() => {
      expect(store.notificationAlarmSound).toBe("C:\\chime.mp3");
    });

    const playPromise = store.playNotificationAlarm();
    store.stopNotificationAlarm();
    resolveAudio?.("SUQz");
    await playPromise;

    expect(store.isNotificationAlarmPlaying).toBe(false);
    expect(audioMock.play).not.toHaveBeenCalled();
  });

  test("rapid playNotificationAlarm calls only start the latest playback", async () => {
    let resolveFirst: ((value: string | null) => void) | undefined;
    let resolveSecond: ((value: string | null) => void) | undefined;
    mocks.getAudioBase64
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve;
          })
      );
    const played: string[] = [];
    vi.stubGlobal(
      "Audio",
      vi.fn(function FakeAudio(src: string) {
        return {
          volume: 1,
          currentTime: 0,
          onended: null,
          pause: vi.fn(),
          play: vi.fn(() => {
            played.push(src);
            return Promise.resolve();
          }),
        };
      })
    );
    mocks.getString.mockImplementation((key, fallback) => Promise.resolve(key === "VRCX_notificationAlarmSound" ? "C:\\chime.mp3" : fallback));

    const store = useNotificationsSettingsStore();
    await vi.waitFor(() => {
      expect(store.notificationAlarmSound).toBe("C:\\chime.mp3");
    });

    const first = store.playNotificationAlarm();
    const second = store.playNotificationAlarm();
    resolveSecond?.("U0VDT05E");
    await second;
    resolveFirst?.("RklSU1Q=");
    await first;

    expect(played).toEqual(["data:audio/mpeg;base64,U0VDT05E"]);
    expect(store.isNotificationAlarmPlaying).toBe(true);
  });

  test("browsing an invalid audio file shows toast error without saving", async () => {
    mocks.openFileSelectorDialog.mockResolvedValue("C:\\bad.mp3");
    mocks.getAudioBase64.mockResolvedValue(null);
    const store = useNotificationsSettingsStore();

    await store.browseNotificationAlarmSound();

    expect(mocks.toastError).toHaveBeenCalledWith("view.settings.notifications.notifications.notification_alarm_sound_invalid");
    expect(store.notificationAlarmSound).toBe("");
    expect(mocks.setString).not.toHaveBeenCalledWith("VRCX_notificationAlarmSound", "C:\\bad.mp3");
  });

  test("browsing a valid audio file saves and clear resets it", async () => {
    mocks.openFileSelectorDialog.mockResolvedValue("C:\\chime.mp3");
    mocks.getAudioBase64.mockResolvedValue("SUQz");
    const audioMock = { volume: 1, currentTime: 0, onended: null, pause: vi.fn(), play: vi.fn(() => Promise.resolve()) };
    vi.stubGlobal(
      "Audio",
      vi.fn(function FakeAudio() {
        return audioMock;
      })
    );
    const store = useNotificationsSettingsStore();

    await store.browseNotificationAlarmSound();
    expect(store.notificationAlarmSound).toBe("C:\\chime.mp3");
    expect(mocks.setString).toHaveBeenCalledWith("VRCX_notificationAlarmSound", "C:\\chime.mp3");

    store.clearNotificationAlarmSound();
    expect(store.notificationAlarmSound).toBe("");
    expect(mocks.remove).toHaveBeenCalledWith("VRCX_notificationAlarmSound");
  });
});
