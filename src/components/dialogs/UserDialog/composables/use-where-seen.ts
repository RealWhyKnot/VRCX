import { computed, ref, watch } from "vue";

import { database } from "@/services/database";
import { filterWhereSeen, type WhereSeenEntry, type WhereSeenFilter } from "@/shared/utils/where-seen";
import { useUserStore } from "@/stores/user";

const ACTIVITY_TAB = "Activity";

const pendingKind = ref<WhereSeenFilter["kind"] | null>(null);

export const isWhereSeenPending = computed(() => pendingKind.value !== null);

function emptyFilter(): WhereSeenFilter {
  return { kind: "", text: "" };
}

export function openWhereSeen(kind: WhereSeenFilter["kind"] = ""): void {
  const { userDialog } = useUserStore();
  pendingKind.value = kind;
  userDialog.activeTab = ACTIVITY_TAB;
  userDialog.lastActiveTab = ACTIVITY_TAB;
}

type WhereSeenSource = {
  userId: () => string;
  isActive: () => boolean;
};

export function useWhereSeen(source: WhereSeenSource, onError: (error: unknown) => void) {
  const entries = ref<WhereSeenEntry[]>([]);
  const isLoading = ref(false);
  const filter = ref<WhereSeenFilter>(emptyFilter());
  let loadedFor = "";
  let ticket = 0;

  async function load(): Promise<void> {
    const userId = source.userId();
    if (!userId) {
      return;
    }
    ticket += 1;
    const current = ticket;
    loadedFor = userId;
    isLoading.value = true;
    try {
      const seen = await database.getUserWhereSeen(userId);
      if (current === ticket) {
        entries.value = seen;
      }
    } catch (error) {
      if (current === ticket) {
        loadedFor = "";
      }
      onError(error);
    } finally {
      if (current === ticket) {
        isLoading.value = false;
      }
    }
  }

  watch(
    source.userId,
    () => {
      ticket += 1;
      loadedFor = "";
      entries.value = [];
      filter.value = emptyFilter();
      isLoading.value = false;
    },
    { flush: "sync" }
  );

  watch(
    () => (source.isActive() && source.userId() !== loadedFor ? source.userId() : ""),
    (userId) => {
      if (userId) {
        void load().catch(onError);
      }
    },
    { immediate: true }
  );

  watch(
    pendingKind,
    (kind) => {
      if (kind !== null) {
        filter.value = { ...emptyFilter(), kind };
        pendingKind.value = null;
      }
    },
    { immediate: true }
  );

  const shown = computed(() => filterWhereSeen(entries.value, filter.value));

  return { entries, isLoading, filter, shown, load };
}
