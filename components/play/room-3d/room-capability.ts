export const ROOM_MINIMUM_VIEWPORT_WIDTH = 1100;
export const POCKET_ROOM_MINIMUM_VIEWPORT_WIDTH = 320;
export const POCKET_ROOM_MINIMUM_VIEWPORT_HEIGHT = 560;

export type RoomPresentationTier =
  | "static"
  | "pocket"
  | "desktop-perspective"
  | "desktop-fisheye";

export type RoomCapabilityReason =
  | "checking"
  | "not-probed"
  | "probe-failed"
  | "narrow-viewport"
  | "coarse-pointer"
  | "reduced-motion"
  | "forced-colors"
  | "zoomed"
  | "save-data"
  | "document-hidden"
  | "webgl2-unavailable";

export type RoomCapabilityInput = Readonly<{
  viewportWidth: number;
  viewportHeight: number;
  finePointer: boolean;
  reducedMotion: boolean;
  forcedColors: boolean;
  zoomScale: number;
  saveData: boolean;
  documentVisible: boolean;
  webgl2Available: boolean;
}>;

export type RoomCapabilityResult = Readonly<{
  eligible: boolean;
  tier: RoomPresentationTier;
  reasons: readonly RoomCapabilityReason[];
}>;

export function evaluateRoomCapability(
  input: RoomCapabilityInput,
): RoomCapabilityResult {
  const reasons: RoomCapabilityReason[] = [];
  const desktop =
    input.viewportWidth >= ROOM_MINIMUM_VIEWPORT_WIDTH && input.finePointer;

  if (
    input.viewportWidth < POCKET_ROOM_MINIMUM_VIEWPORT_WIDTH ||
    (!desktop && input.viewportHeight < POCKET_ROOM_MINIMUM_VIEWPORT_HEIGHT)
  ) {
    reasons.push("narrow-viewport");
  }
  if (input.reducedMotion) reasons.push("reduced-motion");
  if (input.forcedColors) reasons.push("forced-colors");
  if (input.zoomScale >= 2) reasons.push("zoomed");
  if (input.saveData) reasons.push("save-data");
  if (!input.documentVisible) reasons.push("document-hidden");
  if (!input.webgl2Available) reasons.push("webgl2-unavailable");

  if (reasons.length > 0) return { eligible: false, tier: "static", reasons };

  return {
    eligible: true,
    tier: desktop ? "desktop-fisheye" : "pocket",
    reasons: [],
  };
}

type NavigatorWithConnection = Navigator & {
  connection?: {
    saveData?: boolean;
  };
};

let cachedWebGL2Support: boolean | null = null;

type CapabilityWorker = Pick<Worker, "onmessage" | "onerror" | "terminate">;
export type RoomGraphicsVerdict = "supported" | "unsupported" | "probe-failed" | "cancelled";
type GraphicsProbe = Readonly<{ verdict: RoomGraphicsVerdict; release?: () => void }>;
const ROOM_GRAPHICS_HANDOFF_MS = 12_000;

export function probeWebGL2InWorker(createWorker: () => CapabilityWorker, timeoutMs = 3_000, signal?: AbortSignal): Promise<GraphicsProbe> {
  return new Promise((resolve) => {
    let worker: CapabilityWorker | undefined;
    let settled = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const release = () => {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", cancel);
      if (!worker) return;
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
      worker = undefined;
    };
    const finish = (verdict: RoomGraphicsVerdict) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (verdict === "supported" && worker) {
        // Destroying the only context before the renderer starts can make the
        // next getContext synchronously wait on driver teardown (Linux/ANGLE).
        // The first stable Room draw releases this tiny context. The deadline
        // bounds its lifetime even if no renderer ever mounts.
        worker.onmessage = null;
        worker.onerror = release;
        timeout = setTimeout(release, ROOM_GRAPHICS_HANDOFF_MS);
        resolve({ verdict, release });
      } else {
        release();
        resolve({ verdict });
      }
    };
    const cancel = () => settled ? release() : finish("cancelled");
    if (signal?.aborted) { cancel(); return; }
    signal?.addEventListener("abort", cancel, { once: true });
    try {
      worker = createWorker();
      worker.onmessage = (event: MessageEvent) => finish(
        event.data?.supported === true ? "supported" : event.data?.supported === false ? "unsupported" : "probe-failed",
      );
      worker.onerror = () => finish("probe-failed");
      timeout = setTimeout(() => finish("probe-failed"), timeoutMs);
    } catch { finish("probe-failed"); }
  });
}

export async function prepareRoomWebGL2Support(signal?: AbortSignal): Promise<GraphicsProbe> {
  if (signal?.aborted) return { verdict: "cancelled" };
  if (cachedWebGL2Support !== null) return { verdict: cachedWebGL2Support ? "supported" : "unsupported" };
  // Older browsers retain the existing fail-closed DOM-canvas probe.
  const probe: GraphicsProbe = typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined"
    ? { verdict: probeDomWebGL2() }
    : await probeWebGL2InWorker(() => new Worker(
      new URL("./room-capability.worker.ts", import.meta.url), { type: "module" },
    ), undefined, signal);
  if (signal?.aborted) {
    probe.release?.();
    return { verdict: "cancelled" };
  }
  cacheGraphicsVerdict(probe.verdict);
  return probe;
}

function cacheGraphicsVerdict(verdict: RoomGraphicsVerdict) {
  if (verdict === "supported" || verdict === "unsupported") cachedWebGL2Support = verdict === "supported";
}

function probeDomWebGL2(): RoomGraphicsVerdict {
  if (typeof document === "undefined") return "unsupported";

  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      depth: true,
      failIfMajorPerformanceCaveat: true,
      powerPreference: "low-power",
      stencil: false,
    });

    if (!context) return "unsupported";
    context.getExtension("WEBGL_lose_context")?.loseContext();
    return "supported";
  } catch {
    return "probe-failed";
  }
}

export function detectWebGL2Support() {
  if (cachedWebGL2Support !== null) return cachedWebGL2Support;
  const verdict = probeDomWebGL2();
  cacheGraphicsVerdict(verdict);
  return verdict === "supported";
}

export function detectRoomCapability(webgl2Available = detectWebGL2Support()): RoomCapabilityResult {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof navigator === "undefined"
  ) {
    return { eligible: false, tier: "static", reasons: ["checking"] };
  }

  const connection = (navigator as NavigatorWithConnection).connection;

  return evaluateRoomCapability({
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    finePointer: window.matchMedia("(pointer: fine)").matches,
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    forcedColors: window.matchMedia("(forced-colors: active)").matches,
    zoomScale: window.visualViewport?.scale ?? 1,
    saveData: connection?.saveData === true,
    documentVisible: document.visibilityState === "visible",
    webgl2Available,
  });
}
