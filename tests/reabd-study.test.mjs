import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { reviewedExports } from "../.agents/skills/maintain-anish-site/scripts/reabd-exports.mjs";
import { scanSensitiveContent } from "../.agents/skills/maintain-anish-site/scripts/sensitive-content.mjs";
import { films, filmAsset } from "../components/play/rooftops/Reabd.films.ts";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { cueSeconds, frameGap, production } from "../components/play/rooftops/Reabd.cues.ts";

test("Reabd uses one-based production cue starts, distinct from the peaks of the effects", () => {
  assert.equal(production.revision, "e7b5cc6e176afc1c131454f53205d7317e81c84d");
  assert.equal(production.source, "songs/red_eyes/README_SETUP.md#L100-L101");
  assert.equal(production.fps, 60);
  assert.equal(production.pushIn, 1.06);
  assert.equal(cueSeconds(1), "0.000");
  assert.deepEqual(production.cues.map(({ id, frame }) => [id, frame, cueSeconds(frame)]), [
    ["lead", 893, "14.867"],
    ["drop", 927, "15.433"],
  ]);
  assert.equal(frameGap, 34);
});

test("the timing illustration is static and references only its own SVG geometry", async () => {
  const view = await readFile(new URL("../components/play/rooftops/Reabd.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(view, /use client|<audio|<video|<iframe|<img|<image|<animate|<script|<canvas|dangerouslySetInnerHTML|\bfetch\(/i);
  const refs = [...view.matchAll(/\bhref="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(refs, ["#reabd-bank", "#reabd-bank", "#reabd-camera", "#reabd-camera"]);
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
    assert.equal(file.byteLength, approved.bytes);
    // Keep embedded text and metadata in scope even for null-delimited MP4s.
    assert.deepEqual(scanSensitiveContent(path, file.toString("latin1").replaceAll("\0", " ")), []);
    assert.ok(file.byteLength < 25 * 1024 * 1024);
    assert.equal(createHash("sha256").update(file).digest("hex"), approved.sha256);
    assert.ok(file.indexOf("moov") >= 0 && file.indexOf("moov") < file.indexOf("mdat"), "metadata precedes the video for progressive playback");
    for (const track of ["avc1", "mp4a"]) assert.ok(file.includes(track), track);
  }
});
