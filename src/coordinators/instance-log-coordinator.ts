import { router } from "../plugins/router";
import { sightingFilterQuery, type SightingFilters } from "../shared/utils/instance-sightings";
import { useGameLogStore } from "../stores/gameLog";
import { useUiStore } from "../stores/ui";
import { logError } from "../stores/vrcx-messages";

export function openInstanceLog(filters: Partial<SightingFilters>): void {
  useUiStore().closeMainDialog();
  void useGameLogStore().setSessionsViewMode("sightings").catch(logError);
  void router.push({ name: "game-log", query: { ...sightingFilterQuery(filters), view: "sightings" } }).catch(logError);
}
