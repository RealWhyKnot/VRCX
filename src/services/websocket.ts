import { ref } from "vue";
import { toast } from "vue-sonner";
import { useFriendStore } from "../stores/friend";
import { useNotificationStore } from "../stores/notification";
import { useUserStore } from "../stores/user";
import { AppDebug } from "./app-config";
import { request } from "./request";
import { watchState } from "./watch-state";
import { field, isRecord, parsePipelineMessage } from "./websocket-guards";
import { handlePipeline } from "./websocket-pipeline";

let webSocket: WebSocket | null = null;
let isConnecting = false;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectAttempt = 0;

let lastWebSocketMessage = "";

let isWebSocketClosedGracefully = true;

const reconnectBaseDelayMs = 5000;
const reconnectMaxDelayMs = 30000;

const wsConnected = ref(false);

export const wsState: { connected: boolean; messageCount: number; bytesReceived: number } = {
  connected: false,
  messageCount: 0,
  bytesReceived: 0,
};

Object.defineProperty(wsState, "connected", {
  enumerable: true,
  get: () => wsConnected.value,
  set: (isConnected: boolean) => {
    wsConnected.value = isConnected;
  },
});

function logError(err: unknown): void {
  console.error(err);
}

function clearReconnectTimer(): void {
  if (reconnectTimer !== null) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function scheduleReconnect(): void {
  if (reconnectTimer !== null || !watchState.isLoggedIn || !watchState.isFriendsLoaded || webSocket !== null || isConnecting) {
    return;
  }
  const delay = Math.min(reconnectBaseDelayMs * 2 ** reconnectAttempt, reconnectMaxDelayMs);
  reconnectAttempt = Math.min(reconnectAttempt + 1, 4);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (watchState.isLoggedIn && watchState.isFriendsLoaded && webSocket === null && !isConnecting) {
      void initWebsocket()?.catch(logError);
    }
  }, delay);
}

export function initWebsocket() {
  if (!watchState.isFriendsLoaded || webSocket !== null || isConnecting) {
    return;
  }
  clearReconnectTimer();
  isConnecting = true;
  return request("auth", {
    method: "GET",
  })
    .then((json) => {
      isConnecting = false;
      if (!watchState.isLoggedIn || !watchState.isFriendsLoaded || webSocket !== null) {
        return;
      }
      if (!isRecord(json)) {
        throw new Error("WebSocket auth response is not an object");
      }
      const token = field(json, "token");
      if (field(json, "ok") && typeof token === "string") {
        connectWebSocket(token);
      } else {
        scheduleReconnect();
      }
    })
    .catch((err: unknown) => {
      isConnecting = false;
      console.error("WebSocket init error:", err);
      scheduleReconnect();
    });
}

function connectWebSocket(token: string) {
  const userStore = useUserStore();
  const notificationStore = useNotificationStore();
  const friendStore = useFriendStore();
  if (webSocket !== null) {
    return;
  }
  const socket = new WebSocket(`${AppDebug.websocketDomain}/?auth=${token}`);
  let isClosed = false;

  const handleClose = (code: number, reason: string) => {
    if (isClosed) {
      return;
    }
    isClosed = true;
    socket.onopen = null;
    socket.onclose = null;
    socket.onerror = null;
    socket.onmessage = null;
    const isCurrentSocket = webSocket === socket;
    if (isCurrentSocket) {
      webSocket = null;
      wsState.connected = false;
    }
    try {
      socket.close();
    } catch (err) {
      console.error("Error closing WebSocket:", err);
    }
    if (!isCurrentSocket) {
      return;
    }
    isWebSocketClosedGracefully = code === 1000 || code === 1001;
    if (!isWebSocketClosedGracefully || AppDebug.debugWebSocket) {
      console.log("WebSocket closed", { code, reason });
    }
    scheduleReconnect();
  };

  socket.onopen = () => {
    if (webSocket !== socket) {
      return;
    }
    reconnectAttempt = 0;
    clearReconnectTimer();
    wsState.connected = true;
    if (!isWebSocketClosedGracefully && watchState.isLoggedIn && watchState.isFriendsLoaded) {
      console.warn("WebSocket reconnected after unexpected closure");
      isWebSocketClosedGracefully = true;
      notificationStore.refreshNotifications().catch(logError);
      friendStore.refreshFriends().catch(logError);
    }
    if (AppDebug.debugWebSocket) {
      console.log("WebSocket connected");
    }
  };
  socket.onclose = ({ code, reason }) => {
    handleClose(code, reason);
  };
  socket.onerror = () => {
    if (AppDebug.errorNoty) {
      toast.dismiss(AppDebug.errorNoty);
    }
    AppDebug.errorNoty = toast.error("WebSocket Error");
    handleClose(1006, "WebSocket Error");
  };
  socket.onmessage = ({ data }: MessageEvent<string>) => {
    try {
      wsState.messageCount++;
      wsState.bytesReceived += data.length;
      if (lastWebSocketMessage === data) {
        return;
      }
      lastWebSocketMessage = data;
      const json = parsePipelineMessage(data);
      handlePipeline({
        json,
      });
      if (AppDebug.debugWebSocket && json.content) {
        let displayName = "";
        const userId = isRecord(json.content) ? field(json.content, "userId") : undefined;
        const user = typeof userId === "string" ? userStore.cachedUsers.get(userId) : undefined;
        if (user) {
          displayName = user.displayName;
        }
        console.log("WebSocket", json.type, displayName, json.content);
      }
    } catch (err) {
      console.error(err);
    }
  };
  webSocket = socket;
}

export function closeWebSocket() {
  clearReconnectTimer();
  reconnectAttempt = 0;
  isConnecting = false;
  isWebSocketClosedGracefully = true;
  const socket = webSocket;
  if (socket === null) {
    wsState.connected = false;
    return;
  }
  socket.onopen = null;
  socket.onclose = null;
  socket.onerror = null;
  socket.onmessage = null;
  webSocket = null;
  wsState.connected = false;
  try {
    socket.close();
  } catch (err) {
    console.error("Error closing WebSocket:", err);
  }
}

export function reconnectWebSocket() {
  if (!watchState.isLoggedIn || !watchState.isFriendsLoaded) {
    return;
  }
  closeWebSocket();
  void initWebsocket()?.catch(logError);
}
