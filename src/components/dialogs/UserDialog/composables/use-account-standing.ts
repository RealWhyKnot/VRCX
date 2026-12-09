import { computed, ref, watch } from "vue";

import { userRequest } from "../../../../api/user";
import { logError } from "../../../../stores/notification/errors";

export type AccountSanction = {
  key: string;
  type: string;
  reason: string;
  status: string;
  createdAt: string;
  expiresAt: string;
};

export type AccountStandingDetail = {
  standing: string | null;
  issueClearDays: number;
  sanctions: AccountSanction[];
};

const SANCTION_FIELDS = {
  id: ["id"],
  type: ["type", "sanctionType", "title", "name", "category"],
  reason: ["reason", "description", "message"],
  status: ["status", "state"],
  createdAt: ["createdAt", "created_at", "created", "issuedAt"],
  expiresAt: ["expiresAt", "expires_at", "expires", "endsAt"],
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toText(value: unknown): string {
  if (typeof value === "string") {
    return value.trim();
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  if (typeof value === "boolean") {
    return String(value);
  }
  return "";
}

function nonEmpty(text: string): string | null {
  return text === "" ? null : text;
}

function pickText(record: Record<string, unknown>, keys: readonly string[]): string {
  for (const key of keys) {
    const text = toText(record[key]);
    if (text) {
      return text;
    }
  }
  return "";
}

export function parseSanction(raw: unknown, index: number): AccountSanction {
  const fallbackKey = `sanction-${String(index)}`;
  if (!isRecord(raw)) {
    return { key: fallbackKey, type: toText(raw), reason: "", status: "", createdAt: "", expiresAt: "" };
  }
  return {
    key: pickText(raw, SANCTION_FIELDS.id) || fallbackKey,
    type: pickText(raw, SANCTION_FIELDS.type),
    reason: pickText(raw, SANCTION_FIELDS.reason),
    status: pickText(raw, SANCTION_FIELDS.status),
    createdAt: pickText(raw, SANCTION_FIELDS.createdAt),
    expiresAt: pickText(raw, SANCTION_FIELDS.expiresAt),
  };
}

export function parseAccountStanding(json: unknown): AccountStandingDetail {
  const record: Record<string, unknown> = isRecord(json) ? json : {};
  const { standing, issueClearDays: days, sanctions } = record;
  const sanctionList: unknown[] = Array.isArray(sanctions) ? sanctions : [];
  return {
    standing: nonEmpty(toText(standing)),
    issueClearDays: typeof days === "number" && Number.isFinite(days) && days > 0 ? Math.ceil(days) : 0,
    sanctions: sanctionList.map((sanction, index) => parseSanction(sanction, index)),
  };
}

export function useAccountStanding(isOwnProfileOpen: () => boolean, fallbackStanding: () => string | null | undefined = () => "") {
  const detail = ref<AccountStandingDetail | null>(null);
  const loading = ref(false);
  const error = ref(false);
  let latestRequest = 0;

  async function refresh(): Promise<void> {
    latestRequest += 1;
    const request = latestRequest;
    loading.value = true;
    error.value = false;
    try {
      const { json } = await userRequest.getAccountStanding();
      if (request === latestRequest) {
        detail.value = parseAccountStanding(json);
      }
    } catch (err) {
      if (request === latestRequest) {
        detail.value = null;
        error.value = true;
      }
      logError(err);
    } finally {
      if (request === latestRequest) {
        loading.value = false;
      }
    }
  }

  watch(
    isOwnProfileOpen,
    (isOpen) => {
      if (isOpen) {
        refresh().catch(logError);
      }
    },
    { immediate: true }
  );

  const loaded = computed(() => detail.value !== null);
  const standing = computed(() => detail.value?.standing ?? toText(fallbackStanding()));
  const issueClearDays = computed(() => detail.value?.issueClearDays ?? 0);
  const sanctions = computed(() => detail.value?.sanctions ?? []);

  return { standing, issueClearDays, sanctions, loading, loaded, error, refresh };
}
