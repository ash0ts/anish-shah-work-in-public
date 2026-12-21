import type { RoomObjectId } from "@/components/play/room-platform/room-object-contract";

type Sign = {
  id: string;
  object: RoomObjectId;
  light: string;
  studies: readonly [string, ...string[]];
};

// Identity, primary route and companion studies are independent of tower order.
// No data, art, provider or renderer imports belong on this navigation path.
export const SIDE_PROJECTS = [
  { id: "quizumi", object: "watch", light: "#ff957b", studies: ["at-the-station"] },
  { id: "tab-to-pitch", object: "rig", light: "#ffb564", studies: ["chord-positions"] },
  { id: "flowblock", object: "play", light: "#71fff5", studies: ["hero-hold", "orbit"] },
  { id: "etch", object: "read", light: "#ffbb8e", studies: ["sunrise"] },
  { id: "toraneko", object: "listen", light: "#ff99bc", studies: ["drop-d"] },
  { id: "myrient", object: "play", light: "#c3b1ff", studies: ["psp-listings"] },
  { id: "cedar", object: "travel", light: "#82dbff", studies: ["cedar-trace"] },
  { id: "commander", object: "collect", light: "#ffd47a", studies: ["lantern-crew", "namecode"] },
  { id: "eco", object: "play", light: "#78e9ba", studies: ["ridgeway"] },
  { id: "reabd", object: "listen", light: "#ff8882", studies: ["three-keys"] },
  { id: "naviwatch", object: "move", light: "#69f4dd", studies: ["naviwatch"] },
  { id: "pedal-partner", object: "rig", light: "#ffb379", studies: ["pedal-partner"] },
  { id: "home-pi", object: "play", light: "#cbaaff", studies: ["home-pi"] },
] as const satisfies readonly Sign[];

export type SideProject = (typeof SIDE_PROJECTS)[number];
export type SideProjectId = SideProject["id"];
export type StudyId = SideProject["studies"][number];

// The subject groups drive the directory and discovery. A study may have a
// rooftop of its own without becoming a separately exported agent record.
export const PROJECT_GROUPS = [
  { id: "fieldwork", studies: ["cedar-trace", "ridgeway"] },
  { id: "sound", studies: ["drop-d", "chord-positions", "pedal-partner"] },
  { id: "motion", studies: ["orbit", "hero-hold", "three-keys"] },
  { id: "print", studies: ["sunrise"] },
  { id: "games", studies: ["lantern-crew", "namecode"] },
  { id: "language", studies: ["at-the-station"] },
  { id: "preservation", studies: ["psp-listings"] },
  { id: "tools", studies: ["naviwatch", "home-pi"] },
] as const satisfies readonly { id: string; studies: readonly StudyId[] }[];

export function resolveStudy(id: string) {
  for (const project of SIDE_PROJECTS) {
    for (const current of project.studies) {
      if (current === id) return { project, current };
    }
  }
}

export function projectForStudy(id: string) {
  return resolveStudy(id)?.project;
}

export function studyHref(id: StudyId) {
  return `/play/projects/${id}` as const;
}

function rooftop(study: StudyId) {
  const project = projectForStudy(study)!;
  // The second camera and tabletop pieces each get a distinct room light.
  const object: RoomObjectId = study === "orbit" ? "watch" :
    study === "namecode" ? "read" : study === "ridgeway" ? "move" : project.object;
  return { ...project, study, object };
}

// The opening three lights also pin the first row of the project index.
// Keep each set on three distinct room objects, regardless of update dates.
export const FREQUENCIES = [
  { id: "tools", signs: (["pedal-partner", "naviwatch", "home-pi"] as const).map(rooftop) },
  { id: "featured", signs: (["three-keys", "sunrise", "orbit"] as const).map(rooftop) },
  { id: "sound", signs: (["drop-d", "chord-positions", "at-the-station"] as const).map(rooftop) },
  { id: "games", signs: (["lantern-crew", "psp-listings", "namecode"] as const).map(rooftop) },
  { id: "fieldwork", signs: (["cedar-trace", "ridgeway", "hero-hold"] as const).map(rooftop) },
] as const;
export const SKYLINE_ORDER = FREQUENCIES.flatMap(({ signs }) => signs.map(sign => sign.study));
