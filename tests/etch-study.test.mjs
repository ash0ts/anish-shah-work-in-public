import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import sharp from "sharp";

// Etch export 2a7af2c731a1d43e9240f631944d0f9b3fffddac, seed 42. Counts
// are the text elements in each sunrise SVG grouped by sun, peak and wave.
// The contour treatment uses the same three masks and counts, relettered
// by prints/letterpress.py (SHA-256 0514b1ecaa6b70252ce8d85135fce0054274820fcf1be6115225ae7b3f0a7b84).
// Only its verified numeric outlines were rasterized, at 3×, to lossless WebP.
const editions = [
  ["minimal", 6, 11, 5,
    "7ea90aa0890c1c91342b19c011e5087d9b7bb8e8672a23d23d2d8d6eea317bd2",
    "a0e14c4bdcad8571aa083eb2fc29be131391034265341806e93a21ed5583614f"],
  ["balanced", 10, 20, 12,
    "3e1f6d1b7fce8724ac2eda5051a6cd60aee4fc657f47509a4f6874acabd7548f",
    "4bb12aeb08341b969dcd82b5b4c1f57774612470e864c4c63106233558ae1d73"],
  ["dense", 24, 44, 22,
    "5076603213a9a4ab1d8d8843828d2ae0c0726aa58a1b73887b710351ef46db77",
    "9e90f86e07d1abb8fa637f5af5ed59bdaee92e268683ce3a574ae819a3e2670d"],
];

test("Etch keeps original study pixels and a distinct, closed set of contour prints", async () => {
  for (const [id, , , , original, contour] of editions) {
    for (const [path, hash, format, width, height] of [
      [`${id}.png`, original, "png", 400, 360],
      [`etch/${id}.webp`, contour, "webp", 1200, 1080],
    ]) {
      const bytes = await readFile(new URL(`../public/assets/play/projects/${path}`, import.meta.url));
      assert.equal(createHash("sha256").update(bytes).digest("hex"), hash, path);
      const image = await sharp(bytes).metadata();
      assert.deepEqual([image.format, image.width, image.height], [format, width, height], path);
    }
  }
});

test("Etch preserves region counts and density order across both treatments", async () => {
  const study = await readFile(new URL("../components/play/rooftops/Etch.tsx", import.meta.url), "utf8");
  const groups = [...study.matchAll(/id: "(\w+)", sun: (\d+), peak: (\d+), wave: (\d+)/g)]
    .map(([, id, ...counts]) => [id, ...counts.map(Number)]);
  assert.deepEqual(groups, editions.map(row => row.slice(0, 4)));
  assert.deepEqual(groups.map(([, sun, peak, wave]) => sun + peak + wave), [22, 42, 90]);
  assert.doesNotMatch(study, /dangerouslySetInnerHTML|use client|\bfetch\(/);
});
