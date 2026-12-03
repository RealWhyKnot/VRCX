import { router } from "../plugins/router";
import { sightingFilterQuery, type SightingFilters } from "../shared/utils/instance-sightings";
import { useUiStore } from "../stores/ui";
import { logError } from "../stores/vrcx-messages";

export function openInstanceLog(filters: Partial<SightingFilters>): void {
  useUiStore().closeMainDialog();
  void router.push({ name: "instance-log", query: sightingFilterQuery(filters) }).catch(logError);
}
