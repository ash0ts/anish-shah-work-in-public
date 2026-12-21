import { FREQUENCIES, type StudyId } from "./play-side-projects.ts";

// Date of the last substantive change to the demonstration on this site.
// All 15 were revised together in a55fe69. Maintenance alone leaves them tied.
const refresh = "2026-12-20";
export const STUDY_UPDATED_ON = {
  "pedal-partner": refresh,
  naviwatch: refresh,
  "home-pi": refresh,
  "three-keys": refresh,
  sunrise: refresh,
  orbit: refresh,
  "drop-d": refresh,
  "chord-positions": refresh,
  "at-the-station": refresh,
  "lantern-crew": refresh,
  "psp-listings": refresh,
  namecode: refresh,
  "cedar-trace": refresh,
  ridgeway: refresh,
  "hero-hold": refresh,
} satisfies Record<StudyId, string>;

export function projectIndexOrder(updatedOn: Readonly<Record<StudyId, string>> = STUDY_UPDATED_ON) {
  const [favorites, ...sets] = FREQUENCIES;
  const remaining = sets.flatMap(set => set.signs.map(sign => sign.study));
  // Stable sort preserves the dial order for same-day updates.
  remaining.sort((a, b) => updatedOn[b].localeCompare(updatedOn[a]));
  return [...favorites.signs.map(sign => sign.study), ...remaining];
}
