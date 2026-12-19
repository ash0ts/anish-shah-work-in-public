// The deck keys are stable. Only these five complete, cleared cuts ship.
export const films = [
  { key: 1, slug: "right-back", seconds: 261 },
  { key: 2, slug: "chimera", seconds: 337 },
  { key: 3, slug: "irony", seconds: 267 },
  { key: 4, slug: "anata", seconds: 219 },
  { key: 6, slug: "red-eyes", seconds: 110 },
] as const;

export type Film = (typeof films)[number];

export function filmAsset(film: Film, extension: "mp4" | "jpg") {
  return `/assets/play/projects/reabd/${film.slug}.${extension}` as const;
}
