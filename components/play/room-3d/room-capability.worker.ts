// One bounded capability probe. No renderer, assets, providers, or scene data.
let supported: boolean | null = null;
try {
  const context = new OffscreenCanvas(1, 1).getContext("webgl2", {
    alpha: true, antialias: false, depth: true,
    failIfMajorPerformanceCaveat: true, powerPreference: "low-power", stencil: false,
  });
  supported = context !== null;
  // Keep the actual context reachable until the parent terminates the worker.
  // Tearing it down before the visible context exists can stall GPU startup.
  if (context) Object.assign(self, { roomProbeContext: context });
} catch {
  // A thrown probe is not a confirmed lack of WebGL2.
}
self.postMessage({ supported });
if (supported !== true) self.close();
