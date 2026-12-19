// The deck keys are stable. Only these five complete, cleared cuts ship.
export const films = [
  { key: 1, slug: "right-back", bytes: 24638953, seconds: 261 },
  { key: 2, slug: "chimera", bytes: 24696278, seconds: 337 },
  { key: 3, slug: "irony", bytes: 24547578, seconds: 267 },
  { key: 4, slug: "anata", bytes: 24551079, seconds: 219 },
  { key: 6, slug: "red-eyes", bytes: 24653903, seconds: 110 },
] as const;

export type Film = (typeof films)[number];

export function filmAsset(film: Film, extension: "mp4" | "jpg") {
  return `/assets/play/projects/reabd/${film.slug}.${extension}` as const;
}
