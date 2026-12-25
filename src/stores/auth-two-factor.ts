import type { Ref } from "vue";
import type { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";
import { authRequest } from "../api/auth";
import { getCurrentUser } from "../coordinators/user-coordinator";
import type { useModalStore } from "./modal";
import { logFailure } from "./log-failure";
import { isRecord, toOtpResult } from "./auth-types";

type Translate = ReturnType<typeof useI18n>["t"];

type TwoFactorPromptDeps = {
  modalStore: ReturnType<typeof useModalStore>;
  twoFactorAuthDialogVisible: Ref<boolean>;
  t: Translate;
  clearCookiesTryLogin: () => Promise<void>;
  resendEmail2fa: () => Promise<void>;
};

type VerifyResponse = {
  json: {
    verified?: boolean;
  };
};

export function formatTwoFactorCode(raw: string): string {
  return raw.replace(/\s+/g, "");
}

export function formatRecoveryCode(raw: string): string {
  const compact = raw.replace(/[^a-z0-9]/gi, "");
  if (compact.length <= 4) {
    return compact;
  }
  return `${compact.slice(0, 4)}-${compact.slice(4)}`;
}

function readErrorStatus(err: unknown): number {
  if (isRecord(err) && typeof err["status"] === "number") {
    return err["status"];
  }
  return 0;
}

export function createTwoFactorPrompts({ modalStore, twoFactorAuthDialogVisible, t, clearCookiesTryLogin, resendEmail2fa }: TwoFactorPromptDeps) {
  async function completeVerification(verification: Promise<VerifyResponse>, invalidCodeKey: string, onRetry: () => void): Promise<void> {
    try {
      const { json } = await verification;
      if (json.verified !== true) {
        toast.error(t(invalidCodeKey));
        onRetry();
        return;
      }
    } catch (err: unknown) {
      console.error(err);
      if (readErrorStatus(err) === 401) {
        clearCookiesTryLogin().catch(logFailure("Clearing cookies failed:"));
        return;
      }
      onRetry();
      return;
    }

    await getCurrentUser().catch(logFailure("Loading the current user failed:"));
  }

  function promptTOTP() {
    if (twoFactorAuthDialogVisible.value) {
      return;
    }
    AppApi.FlashWindow().catch(logFailure("Flashing the window failed:"));
    twoFactorAuthDialogVisible.value = true;
    modalStore
      .otpPrompt({
        title: t("prompt.totp.header"),
        description: t("prompt.totp.description"),
        mode: "totp",
        cancelText: t("prompt.totp.use_otp"),
        confirmText: t("prompt.totp.verify"),
      })
      .then((result: unknown) => {
        const { ok, reason, value } = toOtpResult(result);
        twoFactorAuthDialogVisible.value = false;

        if (reason === "cancel") {
          promptOTP();
          return;
        }
        if (!ok) return;

        const code = formatTwoFactorCode(value);
        if (!code) {
          toast.error(t("prompt.totp.input_error"));
          promptTOTP();
          return;
        }

        void completeVerification(authRequest.verifyTOTP({ code }), "prompt.totp.input_error", promptTOTP).catch(
          logFailure("Verifying the two-factor code failed:")
        );
      })
      .catch(() => {
        twoFactorAuthDialogVisible.value = false;
      });
  }

  function promptOTP() {
    if (twoFactorAuthDialogVisible.value) {
      return;
    }
    AppApi.FlashWindow().catch(logFailure("Flashing the window failed:"));
    twoFactorAuthDialogVisible.value = true;
    modalStore
      .otpPrompt({
        title: t("prompt.otp.header"),
        description: t("prompt.otp.description"),
        mode: "otp",
        cancelText: t("prompt.otp.use_totp"),
        confirmText: t("prompt.otp.verify"),
      })
      .then((result: unknown) => {
        const { ok, reason, value } = toOtpResult(result);
        twoFactorAuthDialogVisible.value = false;

        if (reason === "cancel") {
          promptTOTP();
          return;
        }
        if (!ok) return;

        const code = formatRecoveryCode(value);
        if (!code) {
          toast.error(t("prompt.otp.input_error"));
          promptOTP();
          return;
        }

        void completeVerification(authRequest.verifyOTP({ code }), "prompt.otp.input_error", promptOTP).catch(
          logFailure("Verifying the two-factor code failed:")
        );
      })
      .catch(() => {
        twoFactorAuthDialogVisible.value = false;
      });
  }

  function promptEmailOTP() {
    if (twoFactorAuthDialogVisible.value) {
      return;
    }
    AppApi.FlashWindow().catch(logFailure("Flashing the window failed:"));
    twoFactorAuthDialogVisible.value = true;
    modalStore
      .otpPrompt({
        title: t("prompt.email_otp.header"),
        description: t("prompt.email_otp.description"),
        mode: "emailOtp",
        cancelText: t("prompt.email_otp.resend"),
        confirmText: t("prompt.email_otp.verify"),
      })
      .then((result: unknown) => {
        const { ok, reason, value } = toOtpResult(result);
        twoFactorAuthDialogVisible.value = false;

        if (reason === "cancel") {
          resendEmail2fa().catch(logFailure("Resending the email code failed:"));
          return;
        }
        if (!ok) return;

        const code = formatTwoFactorCode(value);
        if (!code) {
          toast.error(t("prompt.email_otp.input_error"));
          promptEmailOTP();
          return;
        }

        void completeVerification(authRequest.verifyEmailOTP({ code }), "prompt.email_otp.input_error", promptEmailOTP).catch(
          logFailure("Verifying the two-factor code failed:")
        );
      })
      .catch(() => {
        twoFactorAuthDialogVisible.value = false;
      });
  }

  function promptForMethods(methods: readonly string[] | undefined): boolean {
    if (!methods || methods.length === 0) {
      return false;
    }
    if (methods.includes("emailOtp")) {
      promptEmailOTP();
    } else if (methods.includes("totp")) {
      promptTOTP();
    } else if (methods.includes("otp")) {
      promptOTP();
    } else {
      promptTOTP();
    }
    return true;
  }

  return { promptTOTP, promptOTP, promptEmailOTP, promptForMethods };
}
