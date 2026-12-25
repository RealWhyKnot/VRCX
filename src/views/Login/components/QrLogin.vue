<template>
  <div v-if="qrImage" class="flex flex-col items-center gap-2 text-center">
    <img :src="qrImage" :alt="t('view.login.qr.button')" width="184" height="184" class="rounded-md" />
    <p v-if="userCode" class="text-base font-semibold tracking-widest select-all tabular-nums">{{ userCode }}</p>
    <p class="text-sm text-muted-foreground">{{ t("view.login.qr.hint") }}</p>
  </div>
  <slot />
  <Button v-if="!qrImage" variant="secondary" size="lg" class="mt-2 w-full" :disabled="isStarting" @click="start">
    <QrCode />
    {{ t("view.login.qr.button") }}
  </Button>
  <template v-else>
    <Button v-if="approvalUrl" variant="secondary" size="lg" class="mt-4 w-full" @click="openInBrowser">
      <ExternalLink />
      {{ t("view.login.qr.open_browser") }}
    </Button>
    <Button size="lg" variant="outline" class="mt-2 w-full" @click="stop">{{ t("view.login.qr.cancel") }}</Button>
  </template>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue";
import Button from "@/components/ui/button/Button.vue";
import { ExternalLink, QrCode } from "lucide-vue-next";
import { toast } from "vue-sonner";
import { useI18n } from "vue-i18n";

import QRCode from "qrcode";

import { AppDebug } from "../../../services/app-config";
import { authRequest } from "../../../api/auth";
import { getCurrentUser } from "../../../coordinators/user-coordinator";
import { useAuthStore } from "../../../stores/auth";
import { logFailure } from "../../../stores/log-failure";
import { webApiService } from "../../../services/webapi";
import { classifyDevicePollError, classifyDevicePollResponse, parseDeviceApproval } from "./qr-login-device";

const { t } = useI18n();
const authStore = useAuthStore();
const active = defineModel<boolean>("active", { default: false });
const qrImage = ref("");
const userCode = ref("");
const approvalUrl = ref("");
const isStarting = ref(false);
let session = 0;
let pollTimer: ReturnType<typeof setTimeout> | null = null;
let resolvePollSleep: (() => void) | null = null;

watch(qrImage, (image) => {
  active.value = !!image;
});

function clearPollTimer() {
  if (pollTimer !== null) {
    clearTimeout(pollTimer);
    pollTimer = null;
  }
  if (resolvePollSleep) {
    const resolve = resolvePollSleep;
    resolvePollSleep = null;
    resolve();
  }
}

function sleepPoll(ms: number): Promise<void> {
  return new Promise<void>((resolve) => {
    resolvePollSleep = resolve;
    pollTimer = setTimeout(() => {
      pollTimer = null;
      resolvePollSleep = null;
      resolve();
    }, ms);
  });
}

function openInBrowser() {
  if (!approvalUrl.value) return;
  Promise.resolve(window.AppApi.OpenLink(approvalUrl.value)).catch(logFailure("Opening the device login link failed:"));
}

async function start() {
  if (isStarting.value) return;
  const current = ++session;
  isStarting.value = true;
  try {
    await webApiService.clearCookies();
    AppDebug.endpointDomain = AppDebug.endpointDomainVrchat;
    AppDebug.websocketDomain = AppDebug.websocketDomainVrchat;
    await authRequest.getConfig();

    const { json: device } = await authRequest.getDeviceCode();
    if (current !== session) return;

    const approval = parseDeviceApproval(device);
    const dataUrl = await QRCode.toDataURL(approval.approvalUrl, { width: 184 });
    if (current !== session) return;

    qrImage.value = dataUrl;
    userCode.value = approval.userCode;
    approvalUrl.value = approval.approvalUrl;
    isStarting.value = false;

    let intervalSeconds = approval.intervalSeconds;
    const deadline = Date.now() + approval.expiresInSeconds * 1000;

    while (current === session) {
      const remainingMs = deadline - Date.now();
      if (remainingMs <= 0) {
        throw new Error("Device code expired");
      }
      await sleepPoll(Math.min(intervalSeconds * 1000, remainingMs));
      if (current !== session) return;
      if (Date.now() >= deadline) {
        throw new Error("Device code expired");
      }

      try {
        const { json } = await authRequest.getDeviceStatus({ deviceCode: approval.deviceCode });
        if (current !== session) return;
        const outcome = classifyDevicePollResponse(json);
        if (outcome === "approved") {
          authStore.queueSaveCredentials();
          await getCurrentUser();
          if (current === session) {
            stop();
          }
          return;
        }
        if (outcome === "slow_down") {
          intervalSeconds = Math.min(intervalSeconds + 5, 60);
        } else if (outcome === "failed") {
          throw new Error("Device login declined");
        }
      } catch (err: unknown) {
        const outcome = classifyDevicePollError(err);
        if (outcome === "slow_down") {
          intervalSeconds = Math.min(intervalSeconds + 5, 60);
        } else if (outcome === "failed") {
          throw err;
        }
      }
    }
  } catch {
    if (current !== session) return;
    stop();
    toast.error(t("view.login.qr.failed"));
  } finally {
    if (current === session) {
      isStarting.value = false;
    }
  }
}

function stop() {
  session++;
  isStarting.value = false;
  clearPollTimer();
  qrImage.value = "";
  userCode.value = "";
  approvalUrl.value = "";
}

onBeforeUnmount(stop);
</script>
