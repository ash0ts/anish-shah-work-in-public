import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { reviewedExports } from "../.agents/skills/maintain-anish-site/scripts/reabd-exports.mjs";
import { scanSensitiveContent } from "../.agents/skills/maintain-anish-site/scripts/sensitive-content.mjs";
import { films, filmAsset } from "../components/play/rooftops/Reabd.films.ts";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { requestedBytes } from "../worker/reabd-media.ts";

test("film seeks accept a single interval and keep both endpoints in bounds", () => {
  for (const [input, start, end] of [
    ["bytes=0-0", 0, 0], ["bytes=3-6", 3, 6], ["bytes=7-", 7, 9],
    ["BYTES=6-15", 6, 9], ["bytes=-2", 8, 9], ["bytes=-99", 0, 9],
  ]) assert.deepEqual(requestedBytes(input, 10), { start, end });
  for (const input of ["bytes=10-", "bytes=7-5", "bytes=-0", "bytes=9999999999999999999999-"]) {
    assert.equal(requestedBytes(input, 10), "unsatisfiable");
  }
  for (const input of [null, "bytes=-", "frames=3-5", "bytes=0-1,4-5", "bytes=2-4x"]) {
    assert.equal(requestedBytes(input, 10), null);
  }
});

test("only the five reviewed Reabd cuts and their posters ship", async () => {
  const dir = new URL("../public/assets/play/projects/reabd/", import.meta.url);
  assert.deepEqual(films.map(f => f.key), [1, 2, 3, 4, 6]);
  assert.deepEqual(films.map(f => "public" + filmAsset(f, "mp4")), [...reviewedExports.keys()]);
  assert.deepEqual((await readdir(dir)).sort(), films.flatMap(f => [f.slug + ".mp4", f.slug + ".jpg"]).sort());
  for (const film of films) {
    const path = "public" + filmAsset(film, "mp4");
    const file = await readFile(new URL("../" + path, import.meta.url));
    const approved = reviewedExports.get(path);
    assert.equal(film.bytes, approved.bytes);
    assert.equal(file.byteLength, approved.bytes);
    // Keep embedded text and metadata in scope even for null-delimited MP4s.
    assert.deepEqual(scanSensitiveContent(path, file.toString("latin1").replaceAll("\0", " ")), []);
    assert.ok(file.byteLength < 25 * 1024 * 1024);
    assert.equal(createHash("sha256").update(file).digest("hex"), approved.sha256);
    assert.ok(file.indexOf("moov") >= 0 && file.indexOf("moov") < file.indexOf("mdat"), "metadata precedes the video for progressive playback");
    for (const track of ["avc1", "mp4a"]) assert.ok(file.includes(track), track);
  }
});
