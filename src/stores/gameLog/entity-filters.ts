import { computed, ref } from "vue";

type CachedUserLike = { displayName?: string | null | undefined };
type CachedGroupLike = { name?: string | null | undefined };

export type EntityFilterDeps = {
  cachedUsers: ReadonlyMap<string, CachedUserLike>;
  cachedGroups: ReadonlyMap<string, CachedGroupLike>;
};

export type EntityFilterKind = "creator" | "participant";

export function isEntityFilterId(value: string): boolean {
  return value.startsWith("usr_") || value.startsWith("grp_");
}

export function resolveEntityFilterLabel(value: string, explicitName: string | undefined, deps: EntityFilterDeps): string {
  const id = value.trim();
  if (!isEntityFilterId(id)) {
    return "";
  }
  const provided = explicitName?.trim() ?? "";
  if (provided) {
    return provided;
  }
  if (id.startsWith("usr_")) {
    return deps.cachedUsers.get(id)?.displayName?.trim() ?? "";
  }
  if (id.startsWith("grp_")) {
    return deps.cachedGroups.get(id)?.name?.trim() ?? "";
  }
  return "";
}

export function createGameLogEntityFilters(deps: EntityFilterDeps) {
  const creator = ref("");
  const participant = ref("");
  const creatorLabel = ref("");
  const participantLabel = ref("");

  const creatorDisplay = computed(() => (isEntityFilterId(creator.value.trim()) && creatorLabel.value ? creatorLabel.value : creator.value));
  const participantDisplay = computed(() =>
    isEntityFilterId(participant.value.trim()) && participantLabel.value ? participantLabel.value : participant.value
  );

  function setInput(kind: EntityFilterKind, text: string) {
    if (kind === "creator") {
      creator.value = text;
      creatorLabel.value = "";
      return;
    }
    participant.value = text;
    participantLabel.value = "";
  }

  function applyFilter(kind: EntityFilterKind, value: string, explicitName?: string) {
    const trimmed = value.trim();
    const resolved = resolveEntityFilterLabel(trimmed, explicitName, deps);
    if (kind === "creator") {
      creator.value = trimmed;
      creatorLabel.value = resolved;
      return;
    }
    participant.value = trimmed;
    participantLabel.value = resolved;
  }

  function clearLabel(kind: EntityFilterKind) {
    if (kind === "creator") {
      creatorLabel.value = "";
      return;
    }
    participantLabel.value = "";
  }

  function clearAll() {
    creator.value = "";
    participant.value = "";
    creatorLabel.value = "";
    participantLabel.value = "";
  }

  return {
    creator,
    participant,
    clearLabel,
    entityCreatorLabel: creatorLabel,
    entityParticipantLabel: participantLabel,
    entityCreatorDisplay: creatorDisplay,
    entityParticipantDisplay: participantDisplay,
    setEntityFilterInput: setInput,
    applyEntityFilter: applyFilter,
    clearEntityFilters: clearAll,
  };
}
