import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";

import summary from "../content/presentation/play-psp-examples.v1.json" with { type: "json" };
import directory from "../content/presentation/play-psp-listings.v1.json" with { type: "json" };
import { archivePage, PAGE_SIZE, regions, SEARCH_LIMIT } from "../lib/server/play-archive.ts";

const rowsFor = title => directory.listings.filter(row => row.title === title);

test("the March 30 PSP capture preserves ordered metadata without filenames or links", () => {
  assert.deepEqual(directory.capture, {
    date: "2026-03-30",
    timestamp: "20260330004052",
    sha256: "61e500d587768cb74d4f17ca22184787bdbda39ce4f19b0587bf59a362a195d0",
  });
  assert.equal(directory.listings.length, 3449);
  assert.equal(new Set(directory.listings.map(row => row.title)).size, 2147);
  assert.equal(regions.length, 28);
  for (const row of directory.listings) {
    assert.deepEqual(Object.keys(row), ["title", "region", "listedAt", "displayedSize", "disc"]);
    assert.ok([null, 1, 2].includes(row.disc));
  }
  assert.doesNotMatch(JSON.stringify(directory), /\.zip|https?:\/\//iu);
  assert.deepEqual(rowsFor("Clannad").map(row => row.disc), [1, 2]);
  assert.equal(rowsFor("PSP System Kiosk Disc 1")[0].disc, null, "only an explicit disc tag qualifies");
  // A few separate listings now look identical. Never merge them or change
  // their order, which also determines existing edition bookmark IDs.
  assert.equal(createHash("sha256").update(JSON.stringify(directory.listings)).digest("hex"),
    "f9d6027cabdedab77eafb8c17baadf7e2bdad0bb238404f1e2a0062028e28e75");
});

test("the room imports only aggregate counts and sizes from the entire capture", async () => {
  const viewerSource = await readFile(new URL("../components/play/rooftops/Archive.tsx", import.meta.url), "utf8");
  assert.match(viewerSource, /play-psp-examples/);
  assert.doesNotMatch(viewerSource, /play-psp-listings|server\/play-archive/);
  assert.deepEqual(summary, {
    listings: 3449,
    titles: 2147,
    regions: 28,
    multiTitleCount: 662,
    topRegions: [
      { name: "Japan", count: 1441 },
      { name: "Europe", count: 794 },
      { name: "USA", count: 703 },
    ],
    totalMiB: 2236262,
    medianMiB: 587.6,
    mostListed: { title: "FIFA 11", count: 19 },
  });
  const titles = Object.groupBy(directory.listings, row => row.title);
  assert.equal(Object.values(titles).filter(rows => rows.length > 1).length, summary.multiTitleCount);
  assert.equal(titles[summary.mostListed.title].length, summary.mostListed.count);
  for (const { name, count } of summary.topRegions) {
    assert.equal(archivePage({ region: name }).total, count);
  }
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

test("filters use dates, titles, disc and region metadata without indexing or echoing archive names", () => {
  const afterBurner = archivePage({ q: "After burner", region: "USA" });
  assert.equal(afterBurner.total, 1);
  assert.equal(afterBurner.records[0].title, "After Burner - Black Falcon");
  assert.equal(afterBurner.records[0].listedAt, "03-Mar-2026 20:59");
  assert.equal(archivePage({ q: "After burner (En,Fr,De,Es,It)" }).total, 0);
  const pasted = archivePage({ q: "Clannad (Japan) (Disc 2).ZIP" });
  assert.equal(pasted.total, 0);
  assert.equal(pasted.search, "");
  assert.doesNotMatch(JSON.stringify(pasted), /\.zip/iu);
  assert.equal(archivePage({ q: "FIFA World Cup South Africa" }).total, 6);
  assert.deepEqual(archivePage({ q: "Clannad Disc 2", region: "Japan" }).records, [rowsFor("Clannad")[1]]);
  const shared = rowsFor("Lumines").filter(row => row.region.length === 2);
  assert.equal(shared.length, 1);
  assert.deepEqual(archivePage({ q: "Lumines (Japan, Korea)", region: "Japan" }).records, shared);
  assert.deepEqual(archivePage({ q: "Lumines (Japan, Korea)", region: "Korea" }).records, shared);
  assert.deepEqual(archivePage({ q: "04-may-2025" }).records, archivePage({ q: "2025-05-04" }).records);
  assert.equal(archivePage({ q: "Clannad", region: "USA" }).total, 0);
});

test("size totals include all matching pages, with one contribution per listing and binary units", () => {
  assert.equal(archivePage({}).sizeMiB, summary.totalMiB);
  assert.equal(archivePage({ page: "144", order: "size" }).sizeMiB, summary.totalMiB);
  assert.equal(archivePage({ region: "Japan", order: "date", page: "15" }).sizeMiB, 1019405.9);
  assert.equal(archivePage({ q: "Lumines (Japan, Korea)" }).sizeMiB, 142.7);
  assert.equal(archivePage({ q: "Clannad Disc", region: "Japan" }).sizeMiB, 2.5 * 1024);
  assert.equal(archivePage({ q: "Clannad", region: "USA" }).sizeMiB, 0);
});

test("ordering uses the listed minute and displayed binary units, keeping ties in capture order", () => {
  const [europe, uk, usa] = rowsFor("007 - From Russia with Love");
  const q = "007 From Russia";
  assert.deepEqual(archivePage({ q, order: "date" }).records, [europe, usa, uk]);
  assert.deepEqual(archivePage({ q, order: "size" }).records, [europe, uk, usa]);
  assert.deepEqual(archivePage({ q: "Clannad Disc", region: "Japan", order: "date" }).records, rowsFor("Clannad"));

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
  assert.equal(edition, "411");
  const bookmarked = archivePage({ edition });
  assert.equal(bookmarked.selected, edition);
  assert.deepEqual(bookmarked.records[bookmarked.editions.indexOf(edition)], rowsFor("Clannad")[1]);
  assert.equal(bookmarked.search, "");
  assert.equal(archivePage({ edition, region: "USA" }).selected, undefined);
  for (const bad of ["0", "0001", "-1", "3450", "20.5", ["1", "2"]]) {
    assert.deepEqual(archivePage({ edition: bad }), archivePage({}));
  }
});
