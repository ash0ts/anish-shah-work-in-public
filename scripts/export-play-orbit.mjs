// node scripts/export-play-orbit.mjs path/to/Refresh-2026/orbit/index.html > content/presentation/play-orbit.v1.json
// Read the approved offline projection as data. Never import the sibling app or
// run the controller embedded in the offline HTML.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { orbitProjection } from "./lib/play-orbit-projection.mjs";

const raw = orbitProjection(await readFile(process.argv[2], "utf8"));
const digest = createHash("sha256").update(raw).digest("hex");
assert.equal(digest, "f04f2491b740278ab3d0ba7f84c3ee32aacf404c012a0c460cf2201039895d85",
  "Recheck the scene, lens, table and all 41 poses before accepting a new projection");

const poses = JSON.parse(raw).map(({ time, x, z, box, operator }, i) => {
  const numbers = text => text.match(/-?\d+\.\d+/gu).map(Number);
  const [operatorX, operatorZ] = numbers(operator);
  const [centerX, centerY, width, height] = numbers(box);
  assert.equal(time, i / 5);
  return {
    seconds: time,
    cameraX: Number(x.toFixed(6)),
    cameraZ: Number(z.toFixed(6)),
    operatorX, operatorZ, centerX, centerY, width, height,
  };
});
assert.equal(poses.length, 41);

// Geometry in metres from FlowBlock src/domain/defaults.ts at the pinned
// revision. The projected bounding boxes use 640 × 360 viewfinder coordinates.
const sample = {
  version: 1,
  id: "orbit",
  source: "5b2b3b41b04c7ad4e60f8cae700c1481aaba4af7",
  plan: "plan-ed46ca9241fa3c9f3b3766ee3c2f15ec",
  projectionSha256: digest,
  cameraHeight: 1.3,
  focalLengthMm: 50,
  table: { width: 1.2, depth: 0.7, height: 0.85 },
  bottle: { height: 0.36, width: 0.22 },
  poses,
};
process.stdout.write(JSON.stringify(sample, null, 2) + "\n");
