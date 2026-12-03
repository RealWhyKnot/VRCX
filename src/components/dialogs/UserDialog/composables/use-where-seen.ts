import { computed, ref, watch } from "vue";

import { database } from "@/services/database";
import { countByKind, filterWhereSeen, frequentHosts, type SeenWithPerson, type WhereSeenEntry, type WhereSeenFilter } from "@/shared/utils/where-seen";
import { useUserStore } from "@/stores/user";

export const WHERE_SEEN_TAB = "seen";

const pendingKind = ref<WhereSeenFilter["kind"]>("");

function emptyFilter(): WhereSeenFilter {
  return { kind: "", creator: "", text: "" };
}

export function openWhereSeen(kind: WhereSeenFilter["kind"] = ""): void {
  const { userDialog } = useUserStore();
  pendingKind.value = kind;
  userDialog.activeTab = WHERE_SEEN_TAB;
  userDialog.lastActiveTab = WHERE_SEEN_TAB;
}

type WhereSeenSource = {
  userId: () => string;
  selfId: () => string;
  isActive: () => boolean;
};

export function useWhereSeen(source: WhereSeenSource, onError: (error: unknown) => void) {
  const entries = ref<WhereSeenEntry[]>([]);
  const seenWith = ref<SeenWithPerson[]>([]);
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
      const [seen, people] = await Promise.all([database.getUserWhereSeen(userId), database.getUserSeenWith(userId, source.selfId())]);
      if (current === ticket) {
        entries.value = seen;
        seenWith.value = people;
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
      seenWith.value = [];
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
      if (kind) {
        filter.value = { ...emptyFilter(), kind };
        pendingKind.value = "";
      }
    },
    { immediate: true }
  );

  const shown = computed(() => filterWhereSeen(entries.value, filter.value));
  const counts = computed(() => countByKind(entries.value));
  const hosts = computed(() => frequentHosts(entries.value));

  function toggleCreator(creatorId: string): void {
    filter.value.creator = filter.value.creator === creatorId ? "" : creatorId;
  }

  return { entries, seenWith, isLoading, filter, shown, counts, hosts, load, toggleCreator };
}
