import { router } from "../plugins/router";
import { sightingFilterQuery, type SightingFilters } from "../shared/utils/instance-sightings";
import { useGameLogStore } from "../stores/gameLog";
import { useUiStore } from "../stores/ui";
import { logError } from "../stores/vrcx-messages";

export type InstanceLogTarget = Partial<SightingFilters> & {
  creatorName?: string | undefined;
  participantName?: string | undefined;
};

export function openInstanceLog(filters: InstanceLogTarget): void {
  const query = sightingFilterQuery(filters);
  query["view"] = "sightings";
  const creatorName = filters.creatorName?.trim() ?? "";
  if (creatorName) {
    query["creatorName"] = creatorName;
  }
  const participantName = filters.participantName?.trim() ?? "";
  if (participantName) {
    query["participantName"] = participantName;
  }
  const gameLogStore = useGameLogStore();
  gameLogStore.resetAppliedSightingsRoute();
  useUiStore().closeMainDialog();
  void gameLogStore.setSessionsViewMode("sightings").catch(logError);
  void router.push({ name: "game-log", query }).catch(logError);
}
