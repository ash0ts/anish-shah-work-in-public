/** Let the usable HTML/poster reach the screen before starting the GPU driver. */
export function afterRoomFirstPaint(signal?: AbortSignal): Promise<void> {
  if (signal?.aborted || performance.getEntriesByName("first-contentful-paint").length > 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let observer: PerformanceObserver | undefined;
    let frame: number | undefined;
    let fallback: ReturnType<typeof setTimeout> | undefined;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      observer?.disconnect();
      if (fallback !== undefined) clearTimeout(fallback);
      if (frame !== undefined) cancelAnimationFrame(frame);
      signal?.removeEventListener("abort", finish);
      resolve();
    };
    signal?.addEventListener("abort", finish, { once: true });
    if (typeof PerformanceObserver !== "undefined" &&
        PerformanceObserver.supportedEntryTypes?.includes("paint")) {
      try {
        observer = new PerformanceObserver((list) => {
          if (list.getEntries().some((entry) => entry.name === "first-contentful-paint")) finish();
        });
        observer.observe({ type: "paint", buffered: true });
        // Animation frames can run before the compositor presents the
        // poster. Trust the paint event, but allow for a silent observer.
        fallback = setTimeout(finish, 1_000);
        return;
      } catch {
        observer?.disconnect();
        observer = undefined;
      }
    }
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(finish);
    });
  });
}
