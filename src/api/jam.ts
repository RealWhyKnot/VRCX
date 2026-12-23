import type { Jam, JamSubmission } from "vrchat";
import type { Json } from "@/types/vrcx";
import { fetchOnDemand } from "./on-demand";
import { requestJson } from "./request-json";

const jamFreshness = 15 * 60_000;

export type JamType = "avatar" | "world";
export type JamState = "announced" | "submissions_open" | "submissions_closed" | "winners_selected" | "closed";

export const jamRequest = {
  getJams(type: JamType, state?: JamState): Promise<Json<Jam>[]> {
    return fetchOnDemand(
      ["jams", type, state ?? "all"],
      () => requestJson<Json<Jam>[]>("jams", { method: "GET", params: state ? { type, states: [state] } : { type } }),
      jamFreshness
    );
  },

  getSubmissions(jamId: string): Promise<Json<JamSubmission>[]> {
    return fetchOnDemand(
      ["jam-submissions", jamId],
      () => requestJson<Json<JamSubmission>[]>(`jams/${encodeURIComponent(jamId)}/submissions`, { method: "GET" }),
      jamFreshness
    );
  },
};
