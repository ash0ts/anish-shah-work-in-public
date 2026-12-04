/** Navigating to Play is intent. Directory mode and capability failures win. */
export function shouldOpenRoom(input: {
  directory: boolean;
  eligible: boolean;
  entered: boolean;
  failed: boolean;
  attempted: boolean;
}) {
  return !input.directory && input.eligible && !input.entered &&
    !input.failed && !input.attempted;
}

export function roomDirectoryHref(search: string) {
  const query = new URLSearchParams(search);
  query.set("view", "directory");
  return `/play?${query.toString()}`;
}

export function isRoomOverview(pathname: string) {
  return pathname === "/play" || pathname === "/play/";
}

export function requestsRoomDirectory(search: Pick<URLSearchParams, "getAll">) {
  const view = search.getAll("view");
  return view.length === 1 && view[0] === "directory";
}

export const ROOM_STARTUP_BUDGET_MS = 12_000;

/** Spend the startup budget only while visible, even if an import stalls. */
export function watchRoomStartupDeadline(onTimeout: () => void) {
  let remaining = ROOM_STARTUP_BUDGET_MS;
  let started: number | null = null;
  let timer: number | undefined;
  let finished = false;

  const pause = () => {
    window.clearTimeout(timer);
    if (started !== null) remaining = Math.max(0, remaining - (performance.now() - started));
    started = null;
  };
  const stop = () => {
    if (finished) return;
    finished = true;
    pause();
    document.removeEventListener("visibilitychange", update);
  };
  const update = () => {
    if (finished) return;
    if (document.visibilityState !== "visible") { pause(); return; }
    if (started !== null) return;
    if (remaining <= 0) { stop(); onTimeout(); return; }
    started = performance.now();
    timer = window.setTimeout(() => { pause(); update(); }, remaining);
  };

  document.addEventListener("visibilitychange", update);
  update();
  return stop;
}
