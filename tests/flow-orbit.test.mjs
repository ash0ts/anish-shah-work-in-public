import assert from "node:assert/strict";
import test from "node:test";
import sample from "../content/presentation/play-orbit.v1.json" with { type: "json" };
import { orbitProjection } from "../scripts/lib/play-orbit-projection.mjs";
import { projectForStudy, studyHref } from "../lib/play-side-projects.ts";

const { poses, cameraHeight, bottle, table, focalLengthMm } = sample;

test("FlowBlock keeps the orbital rehearsal distinct from the timed take", () => {
  assert.equal(projectForStudy(sample.id)?.id, "flowblock");
  assert.deepEqual(projectForStudy("hero-hold")?.studies, ["hero-hold", "orbit"]);
  assert.equal(studyHref(sample.id), "/play/projects/orbit");
  assert.equal(sample.plan, "plan-ed46ca9241fa3c9f3b3766ee3c2f15ec");
  assert.equal(sample.projectionSha256, "f04f2491b740278ab3d0ba7f84c3ee32aacf404c012a0c460cf2201039895d85");
});

test("the camera and operator follow the 45 degree arc together over eight seconds", () => {
  assert.equal(poses.length, 41);
  const radius = poses[20].cameraZ;
  assert.equal((radius * Math.PI / 4).toFixed(2), "1.74");
  poses.forEach(({ seconds, cameraX, cameraZ, operatorX, operatorZ }, i) => {
    const bearing = (i - 20) * Math.PI / 160;
    assert.equal(seconds, i / 5);
    assert.ok(Math.abs(cameraX - Math.sin(bearing) * radius) < 1e-6);
    assert.ok(Math.abs(cameraZ - Math.cos(bearing) * radius) < 1e-6);
    assert.ok(Math.abs(operatorX - Math.sin(bearing) * (radius + .45)) < .0001);
    assert.ok(Math.abs(operatorZ - Math.cos(bearing) * (radius + .45)) < .0001);
  });
});

test("all 41 exported frame bounds match a fresh projection of the product volume", () => {
  // Pinhole projection of the eight corners at a 640 × 360 reference size.
  // The ceramic silhouette and label are illustration only.
  for (const p of poses) {
    const corners = [];
    const r = Math.hypot(p.cameraX, p.cameraZ);
    const rise = table.height + bottle.height / 2 - cameraHeight;
    const length = Math.hypot(r, rise);
    for (const x of [-bottle.width / 2, bottle.width / 2]) {
      for (const z of [-bottle.width / 2, bottle.width / 2]) {
        for (const h of [0, bottle.height]) {
          const a = x - p.cameraX, b = z - p.cameraZ;
          const forward = -(p.cameraX * a + p.cameraZ * b) / r;
          const lateral = (p.cameraZ * a - p.cameraX * b) / r;
          const vertical = table.height + h - cameraHeight;
          const depth = (r * forward + rise * vertical) / length;
          const scale = 640 * focalLengthMm / (36 * depth);
          corners.push([
            320 + lateral * scale,
            180 - (r * vertical - rise * forward) * scale / length,
          ]);
        }
      }
    }
    for (const [axis, center, size] of [[0, p.centerX, p.width], [1, p.centerY, p.height]]) {
      const values = corners.map(corner => corner[axis]);
      assert.ok(Math.abs(Math.min(...values) - (center - size / 2)) < .001);
      assert.ok(Math.abs(Math.max(...values) - (center + size / 2)) < .001);
    }
  }
});

test("the Orbit importer separates reviewed camera data from new offline scenery", () => {
  const pose = { time: 0, x: -1, z: 2, height: .43, camera: "a", operator: "b", box: "c", bottle: "d", label: "e" };
  const html = p => `<script>(function(frames){throw Error("do not run")})(${JSON.stringify([p])});</script>`;
  const original = orbitProjection(html(pose));
  assert.equal(orbitProjection(html({ front: "art", side: "wall", angle: -22.5, ...pose })), original);
  assert.equal(orbitProjection(html({ box: "c", ...pose })), original);
  assert.notEqual(orbitProjection(html({ ...pose, x: 1 })), original);
  assert.throws(() => orbitProjection(html({ ...pose, z: undefined })), /Missing/);
  assert.throws(() => orbitProjection(html(pose) + html(pose)), /Expected one/);
});
