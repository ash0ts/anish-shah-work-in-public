export const SITE_MEASUREMENT_PATH = "/api/site-measurement";
export const SITE_MEASUREMENT_DATASET = "portfolio_measurement_v1";
export const SITE_MEASUREMENT_BODY_LIMIT = 512;

export const measurementGroups = [
  "home", "about", "work", "project", "sources", "privacy", "room", "rig", "play",
] as const;
export const measurementSources = [
  "google", "bing", "ai", "github", "linkedin", "other", "unknown",
] as const;
const timings = ["lcp", "inp", "cls", "room_ready"] as const;
const actions = [
  "project_open", "artifact_click", "speaker_copy", "room_open", "room_fallback", "rig_open",
] as const;
export type MeasurementGroup = typeof measurementGroups[number];
export type MeasurementSource = typeof measurementSources[number];
export type MeasurementTiming = typeof timings[number];
export type MeasurementAction = typeof actions[number];
export type SiteMeasurement =
  | { event: "entry"; group: MeasurementGroup; source: MeasurementSource }
  | { event: MeasurementTiming; group: MeasurementGroup; value: number }
  | { event: MeasurementAction; group: MeasurementGroup };

const actionGroups: Record<MeasurementAction, MeasurementGroup> = {
  project_open: "project",
  artifact_click: "project",
  speaker_copy: "about",
  room_open: "room",
  room_fallback: "room",
  rig_open: "rig",
};
const timingMax: Record<MeasurementTiming, number> = {
  lcp: 60_000, inp: 60_000, cls: 5, room_ready: 60_000,
};
const tags = new Map<string, MeasurementSource>([
  ["?utm_source=google", "google"],
  ["?utm_source=bing", "bing"],
  ["?utm_source=chatgpt.com", "ai"],
  ["?utm_source=perplexity", "ai"],
  ["?utm_source=github", "github"],
  ["?utm_source=linkedin", "linkedin"],
]);
const pageGroups = new Map<string, MeasurementGroup>([
  ["/", "home"], ["/about", "about"], ["/work", "work"], ["/sources", "sources"],
  ["/privacy", "privacy"], ["/play", "room"], ["/play/rig", "rig"],
  ...["watch", "read", "listen", "collect", "games", "move", "travel"].map(
    (slug): [string, MeasurementGroup] => [`/play/${slug}`, "play"],
  ),
]);

export function measurementPage(pathname: string, search: string): MeasurementGroup | null {
  if (search !== "" && !tags.has(search)) return null;
  return pageGroups.get(pathname) ?? (/^\/work\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pathname) ? "project" : null);
}

export function measurementEntrySource(search: string, referrer: string): MeasurementSource {
  const tag = tags.get(search);
  if (tag) return tag;
  try {
    const host = new URL(referrer).hostname.toLowerCase();
    if (["google.com", "www.google.com", "www.google.co.uk", "www.google.ca", "www.google.de"].includes(host)) return "google";
    if (["bing.com", "www.bing.com"].includes(host)) return "bing";
    if (["chatgpt.com", "chat.openai.com", "perplexity.ai", "www.perplexity.ai", "claude.ai", "gemini.google.com", "copilot.microsoft.com"].includes(host)) return "ai";
    if (host === "github.com") return "github";
    if (["linkedin.com", "www.linkedin.com", "lnkd.in"].includes(host)) return "linkedin";
    return "other";
  } catch {
    return "unknown";
  }
}

function includes<T extends string>(allowed: readonly T[], candidate: unknown): candidate is T {
  return typeof candidate === "string" && (allowed as readonly string[]).includes(candidate);
}

/** Project the exact accepted keys; never forward request objects or metadata. */
export function parseSiteMeasurement(input: unknown): SiteMeasurement | null {
  if (input === null || typeof input !== "object" || Array.isArray(input)) return null;
  const { event, group, source, value } = input as Record<string, unknown>;
  const count = Object.keys(input).length;
  if (!includes(measurementGroups, group)) return null;
  if (event === "entry" && count === 3 && includes(measurementSources, source)) {
    return { event, group, source };
  }
  if (includes(actions, event) && count === 2 && actionGroups[event] === group) return { event, group };
  if (includes(timings, event) && count === 3 && typeof value === "number" &&
      Number.isFinite(value) && value >= 0 && value <= timingMax[event] &&
      (event !== "room_ready" || group === "room")) {
    // Drop sub-bucket precision before the write. No client time or identifiers.
    const rounded = event === "cls" ? Math.round(value * 1_000) / 1_000 : Math.round(value / 25) * 25;
    return { event, group, value: rounded };
  }
  return null;
}
