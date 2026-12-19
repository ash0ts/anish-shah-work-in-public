// Rebuild from the reviewed Myrient Memorial metadata file. No network, raw
// directory HTML, source paths, game binaries or download URLs enter the site.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";

const input = process.argv[2];
if (!input) throw new Error("Pass the reviewed games.json as the only argument.");
const { capture, games } = JSON.parse(await readFile(input, "utf8"));
assert.deepEqual(capture, {
  date: "2026-03-30",
  timestamp: "20260330004052",
  sha256: "61e500d587768cb74d4f17ca22184787bdbda39ce4f19b0587bf59a362a195d0",
});

const listings = games.map(({ title, filename, region, listedAt, displayedSize }) => {
  assert.match(filename, /^[^<>/\\:\u0000-\u001f]+\.zip$/u);
  assert.ok(region.length > 0 && region.every(tag => /^[A-Za-z ]+$/u.test(tag)));
  assert.ok(title && filename.startsWith(`${title} (${region.join(", ")})`));
  assert.match(listedAt, /^\d{2}-[A-Z][a-z]{2}-\d{4} \d{2}:\d{2}$/u);
  assert.match(displayedSize, /^\d+\.\d (MiB|GiB)$/u);
  return { title, filename, region, listedAt, displayedSize };
});
assert.equal(listings.length, 3449);
assert.equal(new Set(listings.map(row => row.filename)).size, listings.length);
assert.equal(new Set(listings.map(row => row.title)).size, 2147);
assert.equal(new Set(listings.flatMap(row => row.region)).size, 28);

const examples = ["007 - From Russia with Love", "Lumines", "Clannad"]
  .map(title => listings.filter(row => row.title === title));
assert.deepEqual(examples.map(rows => rows.length), [3, 3, 2]);

const target = new URL("../../content/presentation/", import.meta.url);
const records = listings.map(row => "    " + JSON.stringify(row)).join(",\n");
await writeFile(new URL("play-psp-listings.v1.json", target),
  `{\n  "capture": ${JSON.stringify(capture)},\n  "listings": [\n${records}\n  ]\n}\n`);
await writeFile(new URL("play-psp-examples.v1.json", target), JSON.stringify(examples, null, 2) + "\n");
