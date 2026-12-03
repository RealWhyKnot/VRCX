import { ref } from "vue";
import { toast } from "vue-sonner";
import type { useI18n } from "vue-i18n";

import { configRepository } from "../../services/config";
import { createLatestRequestGuard } from "../../shared/utils/async-sequence";
import { debounce } from "../../shared/utils/common";

type ActiveAlarmChime = {
  ctx: AudioContext;
  master: GainNode;
};

const audioMimeTypes = new Map<string, string>([
  [".mp3", "audio/mpeg"],
  [".wav", "audio/wav"],
  [".ogg", "audio/ogg"],
  [".oga", "audio/ogg"],
  [".opus", "audio/ogg"],
  [".flac", "audio/flac"],
  [".m4a", "audio/mp4"],
  [".mp4", "audio/mp4"],
  [".aac", "audio/aac"],
  [".webm", "audio/webm"],
  [".weba", "audio/webm"],
]);

function playAlarmChime(volume: number, onEnded: () => void, logRejection: (msg: string) => (err: unknown) => void): ActiveAlarmChime | null {
  const AudioContextCtor = globalThis.AudioContext;
  if (typeof AudioContextCtor !== "function") {
    return null;
  }
  const ctx = new AudioContextCtor();
  const master = ctx.createGain();
  master.gain.value = volume;
  master.connect(ctx.destination);
  const envelope = ctx.createGain();
  envelope.connect(master);
  [880, 1320].forEach((frequency, i) => {
    const start = ctx.currentTime + i * 0.15;
    const osc = ctx.createOscillator();
    osc.frequency.value = frequency;
    osc.connect(envelope);
    envelope.gain.setValueAtTime(0.3, start);
    envelope.gain.exponentialRampToValueAtTime(0.001, start + 0.15);
    osc.start(start);
    osc.stop(start + 0.15);
    if (i === 1) {
      osc.onended = () => {
        ctx.close().catch(logRejection("Closing alarm audio context failed:"));
        onEnded();
      };
    }
  });
  return { ctx, master };
}

async function loadAlarmAudio(path: string): Promise<HTMLAudioElement | null> {
  const extIndex = path.lastIndexOf(".");
  if (extIndex < 0) {
    return null;
  }
  const mimeType = audioMimeTypes.get(path.slice(extIndex).toLowerCase());
  if (!mimeType) {
    return null;
  }
  const base64 = await AppApi.GetAudioBase64(path).catch((error: unknown) => {
    console.error("Failed to read alarm audio file:", error);
    return null;
  });
  if (!base64) {
    return null;
  }
  return new Audio(`data:${mimeType};base64,${base64}`);
}

export function createNotificationAlarm(deps: {
  t: ReturnType<typeof useI18n>["t"];
  logRejection: (message: string) => (error: unknown) => void;
  saveSetting: (save: Promise<void>) => void;
}) {
  const { t, logRejection, saveSetting } = deps;

  const notificationAlarmSound = ref("");
  const notificationAlarmVolume = ref(100);
  let notificationAlarmAudio: HTMLAudioElement | null = null;
  let activeAlarmChime: ActiveAlarmChime | null = null;
  const isNotificationAlarmPlaying = ref(false);
  const playbackGuard = createLatestRequestGuard();
  const persistNotificationAlarmVolume = debounce((value: number) => {
    saveSetting(configRepository.setInt("VRCX_notificationAlarmVolume", value));
  }, 300);

  async function browseNotificationAlarmSound() {
    const patterns = Array.from(audioMimeTypes.keys())
      .map((ext) => `*${ext}`)
      .join(";");
    const path = isHostLinux
      ? await window.electron.openFileDialog()
      : await AppApi.OpenFileSelectorDialog("", ".mp3", `Audio Files (${patterns})|${patterns}`);
    if (!path) {
      return;
    }
    const audio = await loadAlarmAudio(path);
    if (!audio) {
      toast.error(t("view.settings.notifications.notifications.notification_alarm_sound_invalid"));
      return;
    }
    stopNotificationAlarm();
    notificationAlarmSound.value = path;
    notificationAlarmAudio = audio;
    saveSetting(configRepository.setString("VRCX_notificationAlarmSound", path));
  }

  function clearNotificationAlarmSound() {
    stopNotificationAlarm();
    notificationAlarmSound.value = "";
    notificationAlarmAudio = null;
    saveSetting(configRepository.remove("VRCX_notificationAlarmSound"));
  }

  function startAlarmChime(volume: number, playbackId: number) {
    const chime = playAlarmChime(
      volume,
      () => {
        if (activeAlarmChime === chime) {
          activeAlarmChime = null;
          if (playbackGuard.isCurrent(playbackId)) {
            isNotificationAlarmPlaying.value = false;
          }
        }
      },
      logRejection
    );
    if (!chime) {
      return;
    }
    activeAlarmChime = chime;
    isNotificationAlarmPlaying.value = true;
  }

  async function playNotificationAlarm() {
    stopNotificationAlarm();
    const playbackId = playbackGuard.next();
    const path = notificationAlarmSound.value;
    if (path && !notificationAlarmAudio) {
      const audio = await loadAlarmAudio(path);
      if (!playbackGuard.isCurrent(playbackId)) {
        return;
      }
      if (path === notificationAlarmSound.value) {
        notificationAlarmAudio = audio;
      }
    }
    if (!playbackGuard.isCurrent(playbackId)) {
      return;
    }
    const volume = notificationAlarmVolume.value / 100;
    if (!path || !notificationAlarmAudio) {
      startAlarmChime(volume, playbackId);
      return;
    }
    notificationAlarmAudio.volume = volume;
    notificationAlarmAudio.onended = () => {
      if (playbackGuard.isCurrent(playbackId)) {
        isNotificationAlarmPlaying.value = false;
      }
    };
    isNotificationAlarmPlaying.value = true;
    notificationAlarmAudio.play().catch(() => {
      if (playbackGuard.isCurrent(playbackId)) {
        startAlarmChime(volume, playbackId);
      }
    });
  }

  function stopNotificationAlarm() {
    playbackGuard.invalidate();
    if (activeAlarmChime) {
      activeAlarmChime.ctx.close().catch(logRejection("Closing alarm audio context failed:"));
      activeAlarmChime = null;
    }
    if (notificationAlarmAudio) {
      notificationAlarmAudio.pause();
      notificationAlarmAudio.currentTime = 0;
    }
    isNotificationAlarmPlaying.value = false;
  }

  function setNotificationAlarmVolume(value: number) {
    notificationAlarmVolume.value = value;
    persistNotificationAlarmVolume(value);
    const volume = value / 100;
    if (notificationAlarmAudio) {
      notificationAlarmAudio.volume = volume;
    }
    if (activeAlarmChime) {
      activeAlarmChime.master.gain.value = volume;
    }
  }

  return {
    notificationAlarmSound,
    notificationAlarmVolume,
    isNotificationAlarmPlaying,
    browseNotificationAlarmSound,
    clearNotificationAlarmSound,
    playNotificationAlarm,
    stopNotificationAlarm,
    setNotificationAlarmVolume,
  };
}
