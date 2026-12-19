import { computed, onScopeDispose, ref, type Ref } from "vue";
import { useIntervalFn } from "@vueuse/core";
import { wsState } from "@/services/websocket";

const GRAPH_POINTS = 60;
const WS_CANVAS_WIDTH = 48;
const WS_CANVAS_HEIGHT = 12;
const SPARKLINE_FALLBACK_COLOR = "oklch(86.4% 0.012 264.5deg)";

function resolveCssColor(variableName: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(variableName).trim();
  if (!value) {
    return "";
  }
  if (value.startsWith("#") || value.startsWith("rgb") || value.startsWith("hsl") || value.startsWith("oklch")) {
    return value;
  }
  return `hsl(${value})`;
}

function readStrokeColor(): string {
  return resolveCssColor("--foreground") || resolveCssColor("--sparkline-fallback") || resolveCssColor("--muted-foreground") || SPARKLINE_FALLBACK_COLOR;
}

export function useStatusBarSparkline(wsCanvasRef: Ref<HTMLCanvasElement | null>) {
  const msgHistory = new Uint32Array(GRAPH_POINTS);
  let headIndex = 0;
  let runningSum = 0;
  const msgsLastMinute = ref(0);
  let lastMsgCount = wsState.messageCount;
  let cachedColor = "";
  let lastCanvas: HTMLCanvasElement | null = null;
  let lastDpr = 0;
  let isDrawnFlatZero = false;

  const invalidateThemeColor = () => {
    cachedColor = "";
    isDrawnFlatZero = false;
  };

  let themeObserver: MutationObserver | null = null;
  if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
    themeObserver = new MutationObserver(invalidateThemeColor);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] });
  }

  const handleVisibilityChange = () => {
    if (typeof document !== "undefined" && !document.hidden) {
      isDrawnFlatZero = false;
      drawSparkline();
    }
  };
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", handleVisibilityChange);
  }

  onScopeDispose(() => {
    themeObserver?.disconnect();
    themeObserver = null;
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    }
  });

  useIntervalFn(() => {
    const currentCount = wsState.messageCount;
    const delta = Math.max(0, currentCount - lastMsgCount);
    lastMsgCount = currentCount;

    const evicted = msgHistory[headIndex] ?? 0;
    msgHistory[headIndex] = delta;
    headIndex = (headIndex + 1) % GRAPH_POINTS;
    runningSum += delta - evicted;

    if (msgsLastMinute.value !== runningSum) {
      msgsLastMinute.value = runningSum;
    }

    if (typeof document !== "undefined" && document.hidden) {
      return;
    }
    if (runningSum === 0 && isDrawnFlatZero) {
      return;
    }
    drawSparkline();
  }, 1000);

  const msgsPerMinuteAvg = computed(() => Math.round(msgsLastMinute.value));

  function drawSparkline() {
    const canvas = wsCanvasRef.value;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    const dpr = window.devicePixelRatio || 1;
    const targetWidth = Math.floor(WS_CANVAS_WIDTH * dpr);
    const targetHeight = Math.floor(WS_CANVAS_HEIGHT * dpr);
    if (canvas !== lastCanvas || dpr !== lastDpr || canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      canvas.style.width = `${WS_CANVAS_WIDTH}px`;
      canvas.style.height = `${WS_CANVAS_HEIGHT}px`;
      lastCanvas = canvas;
      lastDpr = dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = WS_CANVAS_WIDTH;
    const h = WS_CANVAS_HEIGHT;
    if (!cachedColor) {
      cachedColor = readStrokeColor();
    }

    ctx.clearRect(0, 0, w, h);

    let max = 1;
    if (runningSum > 0) {
      for (let i = 0; i < GRAPH_POINTS; i++) {
        const value = msgHistory[i] ?? 0;
        if (value > max) {
          max = value;
        }
      }
    }
    const step = w / (GRAPH_POINTS - 1);

    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = cachedColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < GRAPH_POINTS; i++) {
      const value = msgHistory[(headIndex + i) % GRAPH_POINTS] ?? 0;
      const x = i * step;
      const y = h - (value / max) * (h - 2);
      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    isDrawnFlatZero = runningSum === 0;
  }

  return { msgsPerMinuteAvg, drawSparkline };
}
