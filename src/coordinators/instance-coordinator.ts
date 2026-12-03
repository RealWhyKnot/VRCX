import { queryRequest } from "../api/query-request";
import { parseLocation } from "../shared/utils/location-parser";

function refreshInstancePlayerCount(instance: string) {
  const L = parseLocation(instance);
  if (L.isRealInstance) {
    void queryRequest
      .fetch("instance.force", {
        worldId: L.worldId,
        instanceId: L.instanceId,
      })
      .catch((err: unknown) => {
        console.error(err);
      });
  }
}

export { refreshInstancePlayerCount };
