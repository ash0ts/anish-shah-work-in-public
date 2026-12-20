// Imported only by the standalone archive route. The room loads aggregates.
import directory from "../../content/presentation/play-psp-listings.v1.json" with { type: "json" };

export const PAGE_SIZE = 24;
export const SEARCH_LIMIT = 128;
export const regions = [...new Set(directory.listings.flatMap(row => row.region))].sort();
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function normalize(text: string) {
  return text.normalize("NFKC").toLowerCase();
}

// A listing timestamp has no stated time zone. Preserve its original spelling
// while allowing searches by ISO date.
// The capture is immutable. Use its one-based row number for a bookmark,
// independent of search text, sort position, title and region.
const index = directory.listings.map((row, i) => {
  const [day, month, year] = row.listedAt.slice(0, 11).split("-");
  const date = [year, String(months.indexOf(month) + 1).padStart(2, "0"), day].join("-");
  const [amount, unit] = row.displayedSize.split(" ");
  return {
    row, edition: String(i + 1),
    text: normalize([row.title, `(${row.region.join(", ")})`, row.disc ? `Disc ${row.disc}` : "", date, row.listedAt].join(" ")),
    date: date + row.listedAt.slice(11),
    sizeTenthsMiB: Math.round(Number(amount) * 10) * (unit === "GiB" ? 1024 : 1),
  };
});

type Query = Record<string, string | string[] | undefined>;

export function isArchiveFilename(q: Query["q"]): boolean {
  return (Array.isArray(q) ? q : [q]).some(value => value && /\.zip\b/iu.test(normalize(value)));
}

export function archivePage({ q, region, page, order, edition }: Query) {
  const query = typeof q === "string" ? q.trim().slice(0, SEARCH_LIMIT) : "";
  // Do not echo a pasted archive filename in the search field or page links.
  const isFilename = isArchiveFilename(q);
  const search = isFilename ? "" : query;
  const tag = typeof region === "string" && regions.includes(region) ? region : "";
  const sort = order === "date" || order === "size" ? order : "";
  // Match a disc label as a phrase. A lone "2" also occurs in every timestamp.
  const terms = normalize(search).match(/disc \d+|\S+/gu) ?? [];
  const matches = isFilename ? [] : index.filter(({ row, text }) =>
    (!tag || row.region.includes(tag)) && terms.every(term => text.includes(term)));
  // Preserve directory order for equal minutes and rounded size ties.
  if (sort === "date") matches.sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  if (sort === "size") matches.sort((a, b) => b.sizeTenthsMiB - a.sizeTenthsMiB);
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const selected = typeof edition === "string" && /^[1-9]\d{0,3}$/u.test(edition)
    ? matches.findIndex(item => item.edition === edition) : -1;
  const current = selected >= 0 ? Math.floor(selected / PAGE_SIZE) + 1 : typeof page === "string" && /^[1-9]\d{0,2}$/u.test(page)
    ? Math.min(pages, Number(page)) : 1;
  const start = (current - 1) * PAGE_SIZE;
  const entries = matches.slice(start, start + PAGE_SIZE);
  return {
    search, tag, sort, current, pages, start,
    total: matches.length,
    sizeMiB: matches.reduce((sum, item) => sum + item.sizeTenthsMiB, 0) / 10,
    distinct: new Set(matches.map(({ row }) => row.title)).size,
    selected: matches[selected]?.edition,
    editions: entries.map(item => item.edition),
    records: entries.map(item => item.row),
  };
}
