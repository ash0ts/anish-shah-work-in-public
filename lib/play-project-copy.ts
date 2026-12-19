import { SITE_COPY } from "./copy";
import { PROJECT_GROUPS, type StudyId } from "./play-side-projects";

const copy = SITE_COPY.play;
// Shared by the server index, room labels and bounded public search. Never
// import the interactive controls or the full archive to look up a title.
const labels = {
  naviwatch: ["navi", copy["side-project-naviwatch-name"]],
  "pedal-partner": ["pedal", copy["side-project-pedal-partner-name"]],
  "home-pi": ["pi", copy["side-project-home-pi-name"]],
  "at-the-station": ["station", copy["projects-station-tools"]],
  "chord-positions": ["chords", copy["side-project-tab-to-pitch-name"]],
  "drop-d": ["listening", copy["projects-toraneko"]],
  "hero-hold": ["hold", copy["projects-flow"]],
  orbit: ["orbit", copy["projects-flow"]],
  sunrise: ["sunrise", copy["projects-etch"]],
  "three-keys": ["keys", copy["side-project-reabd-name"]],
  "cedar-trace": ["cedar", copy["projects-gi"]],
  ridgeway: ["road", copy["projects-eco"]],
  namecode: ["namecode", copy["projects-boxjack"]],
  "lantern-crew": ["lantern", copy["projects-commander"]],
  "psp-listings": ["psp", copy["projects-myrient"]],
} as const satisfies Record<StudyId, readonly [string, string]>;

export function studyCopy(study: StudyId) {
  const [key, tool] = labels[study];
  return {
    title: copy[`projects-${key}`],
    description: copy[`projects-${key}-intro`],
    story: copy[`projects-${key}-story`],
    result: copy[`projects-${key}-result`],
    tool,
    // Both camera studies belong to FlowBlock. Their adjacent controls
    // need distinct names, even though they share the same credit.
    control: study === "hero-hold" ? copy["projects-hold"] :
      study === "orbit" ? copy["projects-orbit-tool"] : tool,
  };
}

export function studyNote(study: Exclude<StudyId, "three-keys" | "psp-listings">) {
  const [key] = labels[study];
  return {
    heading: copy[`projects-${key}-note`],
    detail: copy[`projects-${key}-detail`],
    reason: copy[`projects-${key}-reason`],
  };
}

export const projectGroups = PROJECT_GROUPS.map(({ id, studies }) => ({
  id, studies, name: copy[`side-projects-${id}`],
}));
