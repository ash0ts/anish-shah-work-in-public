/** Let the usable HTML/poster reach the screen before starting the GPU driver. */
export function afterRoomFirstPaint(signal?: AbortSignal): Promise<void> {
  if (signal?.aborted || performance.getEntriesByName("first-contentful-paint").length > 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let observer: PerformanceObserver | undefined;
    let frame: number | undefined;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      observer?.disconnect();
      if (frame !== undefined) cancelAnimationFrame(frame);
      signal?.removeEventListener("abort", finish);
      resolve();
    };
    signal?.addEventListener("abort", finish, { once: true });
    // Even a browser that advertises Paint Timing can omit the entry. Two
    // visible frames provide a paint opportunity without an indefinite wait.
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(finish);
    });
    if (typeof PerformanceObserver !== "undefined" &&
        PerformanceObserver.supportedEntryTypes?.includes("paint")) {
      try {
        observer = new PerformanceObserver((list) => {
          if (list.getEntries().some((entry) => entry.name === "first-contentful-paint")) finish();
        });
        observer.observe({ type: "paint", buffered: true });
      } catch {
        // The frame fallback still owns completion when observation fails.
      }
    }
  });
}
