import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";

import examples from "../content/presentation/play-psp-examples.v1.json" with { type: "json" };
import directory from "../content/presentation/play-psp-listings.v1.json" with { type: "json" };
import { archivePage, PAGE_SIZE, regions, SEARCH_LIMIT } from "../lib/server/play-archive.ts";

test("the March 30 PSP capture contains unique filenames and only reviewed metadata", () => {
  assert.deepEqual(directory.capture, {
    date: "2026-03-30",
    timestamp: "20260330004052",
    sha256: "61e500d587768cb74d4f17ca22184787bdbda39ce4f19b0587bf59a362a195d0",
  });
  assert.equal(directory.listings.length, 3449);
  assert.equal(new Set(directory.listings.map(row => row.filename)).size, 3449);
  assert.equal(new Set(directory.listings.map(row => row.title)).size, 2147);
  assert.equal(regions.length, 28);
  for (const row of directory.listings) {
    assert.deepEqual(Object.keys(row), ["title", "filename", "region", "listedAt", "displayedSize"]);
    assert.match(row.filename, /^[^<>/\\:\u0000-\u001f]+\.zip$/u);
    assert.ok(row.filename.startsWith(`${row.title} (${row.region.join(", ")})`));
  }
  // Pin all filename tags, timestamps and displayed sizes to the reviewed projection.
  assert.equal(createHash("sha256").update(JSON.stringify(directory.listings)).digest("hex"),
    "a044579f88d98706d9034725066ace33b7935b5231c77ee50ae5c71a02a88956");
});

test("the room imports only three sets of editions and preserves disc and region distinctions", async () => {
  const viewerSource = await readFile(new URL("../components/play/rooftops/Archive.tsx", import.meta.url), "utf8");
  assert.match(viewerSource, /play-psp-examples/);
  assert.doesNotMatch(viewerSource, /play-psp-listings|server\/play-archive/);
  assert.deepEqual(examples.map(rows => rows.length), [3, 3, 2]);
  assert.deepEqual(examples, ["007 - From Russia with Love", "Lumines", "Clannad"]
    .map(title => directory.listings.filter(row => row.title === title)));
  assert.deepEqual(examples[1].map(row => row.region), [["Japan"], ["Japan", "Korea"], ["Korea"]]);
  assert.equal(examples[2][0].listedAt, examples[2][1].listedAt);
  assert.notEqual(examples[2][0].displayedSize, examples[2][1].displayedSize);
});

test("all 3,449 records remain reachable through bounded pages without client state", () => {
  const first = archivePage({});
  assert.equal(first.records.length, PAGE_SIZE);
  assert.equal(first.distinct, 2147);
  assert.equal(first.pages, 144);
  const pages = Array.from({ length: first.pages }, (_, i) => archivePage({ page: String(i + 1) }));
  assert.deepEqual(pages.flatMap(p => p.records), directory.listings);
  assert.equal(pages.at(-1).records.length, 17);
  for (const page of ["1.5", "-5", "1e2", "2x", ["2", "3"], "1".repeat(2000)]) {
    assert.equal(archivePage({ page }).current, 1);
  }
  assert.equal(archivePage({ page: "999" }).current, first.pages);
  assert.equal(archivePage({ q: "q".repeat(4096) }).search.length, SEARCH_LIMIT);
});

test("filters support ISO and original dates, partial filenames, multi-region tags and empty results", () => {
  const afterBurner = archivePage({ q: "After burner", region: "USA" });
  assert.equal(afterBurner.total, 1);
  assert.equal(afterBurner.records[0].filename, "After Burner - Black Falcon (USA) (En,Fr,De,Es,It).zip");
  assert.equal(afterBurner.records[0].listedAt, "03-Mar-2026 20:59");
  assert.equal(archivePage({ q: "FIFA World Cup South Africa" }).total, 6);
  assert.deepEqual(archivePage({ q: "Clannad Disc 2", region: "Japan" }).records, [examples[2][1]]);
  assert.deepEqual(archivePage({ q: "Lumines (Japan, Korea)", region: "Japan" }).records, [examples[1][1]]);
  assert.deepEqual(archivePage({ q: "Lumines (Japan, Korea)", region: "Korea" }).records, [examples[1][1]]);
  assert.deepEqual(archivePage({ q: "04-may-2025" }).records, archivePage({ q: "2025-05-04" }).records);
  assert.equal(archivePage({ q: "Clannad", region: "USA" }).total, 0);
});

test("ordering uses the listed minute and displayed binary units, keeping ties in capture order", () => {
  const [europe, uk, usa] = examples[0];
  const q = "007 From Russia";
  assert.deepEqual(archivePage({ q, order: "date" }).records, [europe, usa, uk]);
  assert.deepEqual(archivePage({ q, order: "size" }).records, [europe, uk, usa]);
  assert.deepEqual(archivePage({ q: "Clannad Disc", region: "Japan", order: "date" }).records, examples[2]);

  const largest = archivePage({ order: "size" });
  assert.equal(largest.records[0].displayedSize, "7.0 GiB");
  assert.equal(largest.pages, archivePage({}).pages);
  assert.equal(archivePage({ order: "date" }).records[0].listedAt, "03-Mar-2026 21:01");
  for (const order of ["name", "DATE", ["date", "size"]]) {
    assert.deepEqual(archivePage({ order }), archivePage({}));
  }
});

test("edition bookmarks resolve the exact disc after sorting without carrying the visitor's search", () => {
  const filtered = archivePage({ q: "Clannad Disc 2", order: "date" });
  const edition = filtered.editions[0];
  const bookmarked = archivePage({ edition });
  assert.equal(bookmarked.selected, edition);
  assert.deepEqual(bookmarked.records[bookmarked.editions.indexOf(edition)], examples[2][1]);
  assert.equal(bookmarked.search, "");
  assert.equal(archivePage({ edition, region: "USA" }).selected, undefined);
  for (const bad of ["0", "0001", "-1", "3450", "20.5", ["1", "2"]]) {
    assert.deepEqual(archivePage({ edition: bad }), archivePage({}));
  }
});
