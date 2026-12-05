// One schedule owns both execution and the required evidence. The hosted lanes
// split by measured suite cost, not just by test count: the GL suites spend
// substantially longer per test than the public page and object fixtures.
export const HOSTED_BROWSER_LANES = Object.freeze(["pages", "interaction"]);
export const DEFAULT_BROWSER_COVERAGE = Object.freeze({
  mode: "conservative-full",
  scopes: Object.freeze(["critical", "public", "objects", "room", "travel"]),
});

export const releaseStressPattern = [
  "twenty real drags never open an object",
  "twenty real Canvas pin clicks",
  "Pocket Room rejects twenty 3D swipe activations",
  "Pocket Room activates every object",
  "Pocket Room ignores idle gaps",
  "sustained slow completed fisheye frames",
].join("|");

const spec = (name) => `tests/browser/${name}.spec.mjs`;
const CHROMIUM_TIMEOUT_MS = 525_000;

function chromium(lane, files) {
  const complete = lane === "complete";
  return {
    id: `chromium-${lane}`, label: complete ? "Critical Chromium coverage" : `Chromium ${lane} coverage`,
    timeoutMs: CHROMIUM_TIMEOUT_MS,
    port: lane === "interaction" ? 4175 : 4174,
    segment: lane === "interaction" ? "release-interaction" : "release-public",
    workers: complete ? 2 : 1,
    arguments_: [...files, "--fully-parallel", "--grep-invert", releaseStressPattern],
  };
}

export function releaseBrowserSchedule(coverage, lane = "complete") {
  if (lane !== "complete" && !HOSTED_BROWSER_LANES.includes(lane)) {
    throw new Error("Unknown Browser Quality lane.");
  }
  const { scopes, modes, lighthouseRoutes, webkit } = coverage ?? DEFAULT_BROWSER_COVERAGE;
  const pages = [
    spec("release-critical"),
    ...(scopes.includes("public") ? ["balanced-portfolio", "site-measurement"].map(spec) : []),
    ...(scopes.includes("objects") ? [spec("object-screens")] : []),
    ...(scopes.includes("travel") ? [spec("travel-atlas")] : []),
  ];
  const interaction = [
    spec("release-config"),
    ...(scopes.includes("public") ? [spec("public-quality")] : []),
    ...(scopes.includes("room") ? ["room-quality", "room-art-direction"].map(spec) : []),
  ];
  const schedule = [chromium(lane, lane === "complete" ? [...pages, ...interaction] : lane === "pages" ? pages : interaction)];

  if (lane !== "pages") {
    if (modes && (modes.simulationExperienceMode !== "disabled" || modes.travelAtlasMode !== "atlas-v1")) {
      schedule.push({
        id: "candidate-modes", label: "Candidate feature configuration", timeoutMs: 60_000,
        port: 4182, segment: "release-feature-modes",
        simulationExperienceMode: modes.simulationExperienceMode, travelAtlasMode: modes.travelAtlasMode,
        arguments_: [spec("release-config")],
      });
    }
    if (scopes.includes("simulation")) {
      schedule.push({
        id: "simulation", label: "Enabled Simulation coverage", timeoutMs: CHROMIUM_TIMEOUT_MS,
        port: 4180, segment: "release-simulation", simulationExperienceMode: "campaign-v1",
        arguments_: [spec("simulation-quality")],
      });
    }
  }

  if (lane !== "interaction") {
    if (!modes || webkit) {
      schedule.push({
        id: "webkit", label: "WebKit Spotify coverage", timeoutMs: 75_000,
        port: 4191, segment: "release-spotify-webkit", config: "playwright.spotify-webkit.config.mjs",
        arguments_: [spec("public-quality"), "--grep", "Spotify rank navigation and consent remain keyboard-first"],
      });
    }
    if (!modes || lighthouseRoutes.length) {
      schedule.push({ id: "lighthouse", label: "Lighthouse coverage", timeoutMs: 3 * 60_000, lighthouseRoutes });
    }
  }
  return schedule;
}
