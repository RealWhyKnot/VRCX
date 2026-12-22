import { logWebRequest } from "./app-config";
import { webApiService } from "./webapi";

const MAX_DETAIL_LENGTH = 200;

function describeFailure(status: number, body: string): string {
  const detail = body.trim();
  if (detail && !detail.startsWith("<")) {
    return `HTTP ${status}: ${detail.slice(0, MAX_DETAIL_LENGTH)}`;
  }
  return status === 403 ? "HTTP 403, possibly a blocked VPN" : `HTTP ${status}`;
}

function parseBody(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch (error) {
    throw new Error("The provider did not return JSON", { cause: error });
  }
}

export async function requestAvatarProvider(url: string, vrcxId: string): Promise<unknown> {
  const response = await webApiService.execute({
    url,
    method: "GET",
    headers: {
      Referer: "https://vrcx.app",
      "VRCX-ID": vrcxId,
    },
  });
  logWebRequest("[EXTERNAL GET]", url, `(${response.status})`, response.data);
  if (response.status !== 200) {
    throw new Error(describeFailure(response.status, response.data));
  }
  return parseBody(response.data);
}
