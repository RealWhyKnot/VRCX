import type { DeviceCodeResponse, DeviceStatusResponse } from "../../../api/auth";

export type DeviceApproval = {
  deviceCode: string;
  userCode: string;
  approvalUrl: string;
  intervalSeconds: number;
  expiresInSeconds: number;
};

export type DevicePollOutcome = "approved" | "pending" | "slow_down" | "failed";

const USER_CODE_PATTERN = /^[A-Za-z0-9-]{4,32}$/u;
const CONTROL_CHAR_PATTERN = /\p{Cc}/u;

export function parseDeviceApproval(device: DeviceCodeResponse): DeviceApproval {
  const { deviceCode, verificationUrlComplete, expiresIn } = device;
  const interval = device.interval ?? 0;
  if (!deviceCode || deviceCode.length > 512 || CONTROL_CHAR_PATTERN.test(deviceCode)) {
    throw new Error("Invalid device code");
  }
  if (!Number.isFinite(expiresIn) || expiresIn < 1 || expiresIn > 3600) {
    throw new Error("Invalid device expiration");
  }
  if (!Number.isFinite(interval) || interval < 0 || interval > expiresIn) {
    throw new Error("Invalid device poll interval");
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(verificationUrlComplete);
  } catch (err: unknown) {
    throw new Error("Invalid device verification URL", { cause: err });
  }

  if (
    parsedUrl.protocol !== "https:" ||
    parsedUrl.hostname !== "vrchat.com" ||
    parsedUrl.pathname !== "/home/device" ||
    parsedUrl.username !== "" ||
    parsedUrl.password !== "" ||
    parsedUrl.port !== "" ||
    parsedUrl.hash !== ""
  ) {
    throw new Error("Untrusted device verification URL");
  }

  const codes = parsedUrl.searchParams.getAll("code");
  const code = codes.length === 1 ? (codes[0] ?? "") : "";
  if (!USER_CODE_PATTERN.test(code)) {
    throw new Error("Invalid device user code");
  }
  if (typeof device.userCode === "string" && device.userCode.length > 0 && device.userCode !== code) {
    throw new Error("Mismatched device user code");
  }

  const approvalUrl = new URL("https://vrchat.com/home/device");
  approvalUrl.searchParams.set("code", code);
  approvalUrl.searchParams.set("source", "app");

  return {
    deviceCode,
    userCode: code,
    approvalUrl: approvalUrl.toString(),
    intervalSeconds: interval === 0 ? 5 : interval,
    expiresInSeconds: expiresIn,
  };
}

function readStatusDetail(response: DeviceStatusResponse): string {
  if (typeof response.error === "string") {
    return response.error;
  }
  if (response.error && typeof response.error.message === "string") {
    return response.error.message;
  }
  return typeof response.status === "string" ? response.status : "";
}

export function classifyDevicePollResponse(response: DeviceStatusResponse): DevicePollOutcome {
  if (response.user && typeof response.user === "object") {
    return "approved";
  }
  const detail = readStatusDetail(response).toLowerCase();
  if (detail.includes("slow_down")) {
    return "slow_down";
  }
  if (detail === "" || detail === "pending" || detail.includes("authorization_pending")) {
    return "pending";
  }
  return "failed";
}

export function classifyDevicePollError(err: unknown): Exclude<DevicePollOutcome, "approved"> {
  if (err instanceof Error) {
    if (/slow_down/i.test(err.message)) {
      return "slow_down";
    }
    if (/authorization_pending/i.test(err.message)) {
      return "pending";
    }
  }
  return "failed";
}
