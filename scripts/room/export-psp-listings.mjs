// Rebuild from the reviewed Myrient Memorial metadata file. Only the exporter
// reads the original filenames. Preserve the input order for old bookmarks.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

const input = process.argv[2];
if (!input) throw new Error("Pass the reviewed games.json as the only argument.");
const { capture, games } = JSON.parse(await readFile(input, "utf8"));
assert.deepEqual(capture, {
  date: "2026-03-30",
  timestamp: "20260330004052",
  sha256: "61e500d587768cb74d4f17ca22184787bdbda39ce4f19b0587bf59a362a195d0",
});

const source = games.map(({ title, filename, region, listedAt, displayedSize }) => {
  assert.match(filename, /^[^<>/\\:\u0000-\u001f]+\.zip$/u);
  assert.ok(region.length > 0 && region.every(tag => /^[A-Za-z ]+$/u.test(tag)));
  assert.ok(title && filename.startsWith(`${title} (${region.join(", ")})`));
  assert.match(listedAt, /^\d{2}-[A-Z][a-z]{2}-\d{4} \d{2}:\d{2}$/u);
  assert.match(displayedSize, /^\d+\.\d (MiB|GiB)$/u);
  return { title, filename, region, listedAt, displayedSize };
});
assert.equal(source.length, 3449);
assert.equal(new Set(source.map(row => row.filename)).size, source.length);
assert.equal(createHash("sha256").update(JSON.stringify(source)).digest("hex"),
  "a044579f88d98706d9034725066ace33b7935b5231c77ee50ae5c71a02a88956");

const listings = source.map(({ title, filename, region, listedAt, displayedSize }) => {
  const disc = filename.match(/\(Disc (\d+)\)/u)?.[1];
  return { title, region, listedAt, displayedSize, disc: disc ? Number(disc) : null };
});

function ranked(values) {
  const counts = new Map();
  for (const name of values) counts.set(name, (counts.get(name) ?? 0) + 1);
  return Array.from(counts, ([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
}

// Count each region tag, including both tags on a shared listing. Sum only
// once per listing, using integer tenths of MiB for the displayed sizes.
const titles = ranked(listings.map(row => row.title));
const regions = ranked(listings.flatMap(row => row.region));
const sizes = listings.map(({ displayedSize }) => {
  const [amount, unit] = displayedSize.split(" ");
  return Math.round(Number(amount) * 10) * (unit === "GiB" ? 1024 : 1);
}).sort((a, b) => a - b);
assert.equal(titles.length, 2147);
assert.equal(regions.length, 28);
const summary = {
  listings: listings.length,
  titles: titles.length,
  regions: regions.length,
  multiTitleCount: titles.filter(({ count }) => count > 1).length,
  topRegions: regions.slice(0, 3),
  totalMiB: sizes.reduce((sum, value) => sum + value, 0) / 10,
  medianMiB: sizes[Math.floor(sizes.length / 2)] / 10,
  mostListed: { title: titles[0].name, count: titles[0].count },
};

const target = new URL("../../content/presentation/", import.meta.url);
const records = listings.map(row => "    " + JSON.stringify(row)).join(",\n");
await writeFile(new URL("play-psp-listings.v1.json", target),
  `{\n  "capture": ${JSON.stringify(capture)},\n  "listings": [\n${records}\n  ]\n}\n`);
await writeFile(new URL("play-psp-examples.v1.json", target), JSON.stringify(summary, null, 2) + "\n");
