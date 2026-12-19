import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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
