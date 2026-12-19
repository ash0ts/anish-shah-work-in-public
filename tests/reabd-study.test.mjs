import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { reviewedExports } from "../.agents/skills/maintain-anish-site/scripts/reabd-exports.mjs";
import { scanSensitiveContent } from "../.agents/skills/maintain-anish-site/scripts/sensitive-content.mjs";
import { films, filmAsset } from "../components/play/rooftops/Reabd.films.ts";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { reabdMedia, requestedBytes } from "../worker/reabd-media.ts";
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

test("only explicit requests for reviewed paths reach the asset binding", async () => {
  const path = filmAsset(films[0], "mp4");
  const url = "https://example.org" + path;
  const calls = [];
  const assets = { fetch: async request => {
    calls.push(request);
    return new Response("wrong file", { headers: { "content-type": "text/html" } });
  } };
  assert.equal(reabdMedia(new Request(url), "/assets/unlisted.mp4", assets), null);
  for (const key of ["sec-purpose", "purpose"]) {
    const request = new Request(url, { headers: { [key]: "prefetch;prerender" } });
    assert.equal((await reabdMedia(request, path, assets)).status, 204);
  }
  assert.equal(calls.length, 0);
  const request = new Request(url + "?x=1", { headers: { cookie: "fixture=1", range: "bytes=0-1" } });
  assert.equal((await reabdMedia(request, path, assets)).status, 502);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, url);
  assert.deepEqual([...calls[0].headers], []);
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
