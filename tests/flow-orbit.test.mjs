import assert from "node:assert/strict";
import test from "node:test";
import sample from "../content/presentation/play-orbit.v1.json" with { type: "json" };
import { orbitProjection } from "../scripts/lib/play-orbit-projection.mjs";
import { projectForStudy, studyHref } from "../lib/play-side-projects.ts";

const { plans, cameraHeight, bottle, focalLengthMm, durationSeconds, sweepDegrees } = sample;
const radians = deg => deg * Math.PI / 180;

test("FlowBlock keeps the three orbital paths distinct from the timed take", () => {
  assert.equal(projectForStudy(sample.id)?.id, "flowblock");
  assert.deepEqual(projectForStudy("hero-hold")?.studies, ["hero-hold", "orbit"]);
  assert.equal(studyHref(sample.id), "/play/projects/orbit");
  assert.equal(sample.source, "a531a8337b75d77b8474735ed4657197ac637c4b");
  assert.equal(sample.fixture, "tests/planner-repair.test.ts");
  assert.equal(sample.engine, "flowblock-engine-v1.1");
  assert.deepEqual([durationSeconds, sweepDegrees, focalLengthMm, cameraHeight], [5, 45, 24, 1.3]);
  assert.deepEqual(plans.map(p => [p.side, p.bearing, p.valid]), [
    ["right", 45, false], ["center", 0, false], ["left", -45, true],
  ]);
  assert.equal(plans[2].minClearance, .4264315);
});

test("each route preserves the camera-right sweep and operator offset over five seconds", () => {
  for (const { poses, bearing, radius } of plans) {
    assert.equal(poses.length, 41);
    poses.forEach((p, i) => {
      const angle = bearing + (i - 20) * sweepDegrees / 40;
      assert.equal(p.seconds, i * durationSeconds / 40);
      assert.equal(p.bearing, angle);
      const x = Math.sin(radians(angle)), z = Math.cos(radians(angle));
      assert.ok(Math.abs(p.cameraX - x * radius) < 1e-6);
      assert.ok(Math.abs(p.cameraZ - z * radius) < 1e-6);
      assert.ok(Math.abs(p.operatorX - x * (radius + sample.operatorOffset)) < 1e-6);
      assert.ok(Math.abs(p.operatorZ - z * (radius + sample.operatorOffset)) < 1e-6);
    });
  }
});

// Independently measure a disc against the nearest point on a rotated box.
function contact(x, z, radius, box) {
  const a = radians(box.yawDeg);
  const dx = x - box.x, dz = z - box.z;
  const localX = dx * Math.cos(a) + dz * Math.sin(a);
  const localZ = dz * Math.cos(a) - dx * Math.sin(a);
  return Math.hypot(
    Math.max(0, Math.abs(localX) - box.width / 2),
    Math.max(0, Math.abs(localZ) - box.depth / 2),
  ) <= radius + sample.margin;
}

test("on the center path only the operator clips the case, on the right both meet the stand", () => {
  const fixtures = [sample.bottle, sample.table, ...sample.obstacles];
  const expected = [
    ["camera/light-stand", "operator/light-stand"], ["operator/equipment-case"], [],
  ];
  plans.forEach(({ poses, violations, checkedSegments, minClearance, valid }, index) => {
    assert.equal(minClearance > 0, valid);
    assert.equal(checkedSegments, 7);
    assert.deepEqual(violations.map(v => v.body + "/" + v.obstacle), expected[index]);
    const sampled = new Set();
    for (const pose of poses) {
      for (const body of ["camera", "operator"]) {
        const hits = fixtures.filter(b =>
          contact(pose[body + "X"], pose[body + "Z"], sample[body + "Radius"], b));
        assert.equal(pose[body + "Hit"], hits.length > 0);
        for (const hit of hits) sampled.add(body + "/" + hit.key);
      }
    }
    assert.deepEqual([...sampled].sort(), expected[index]);
  });
  assert.ok(plans[0].poses[40].cameraHit && plans[0].poses[40].operatorHit);
  assert.ok(!plans[1].poses[20].cameraHit && plans[1].poses[20].operatorHit);
});

test("all 123 exported frame bounds match a fresh projection of the product volume", () => {
  // Pinhole projection of the eight corners at a 640 × 360 reference size.
  // The ceramic silhouette and label are illustration only.
  for (const p of plans.flatMap(plan => plan.poses)) {
    const corners = [];
    const r = Math.hypot(p.cameraX, p.cameraZ);
    const rise = bottle.baseHeight + bottle.height / 2 - cameraHeight;
    const length = Math.hypot(r, rise);
    for (const x of [-bottle.width / 2, bottle.width / 2]) {
      for (const z of [-bottle.depth / 2, bottle.depth / 2]) {
        for (const h of [0, bottle.height]) {
          const a = x - p.cameraX, b = z - p.cameraZ;
          const forward = -(p.cameraX * a + p.cameraZ * b) / r;
          const lateral = (p.cameraZ * a - p.cameraX * b) / r;
          const vertical = bottle.baseHeight + h - cameraHeight;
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

test("the data-only importer rejects edited geometry and unexpected fields", () => {
  const { id, ...projection } = structuredClone(sample);
  assert.equal(id, "orbit");
  const raw = JSON.stringify(projection);
  assert.deepEqual(orbitProjection(raw), sample);
  assert.throws(() => orbitProjection("<script>" + raw + "</script>"), /Unreviewed/);
  projection.plans[0].poses[0].extra = "unreviewed";
  assert.throws(() => orbitProjection(JSON.stringify(projection)), /Unreviewed/);
  delete projection.plans[0].poses[0].extra;
  projection.plans[1].poses[20].operatorHit = false;
  assert.throws(() => orbitProjection(JSON.stringify(projection)), /Unreviewed/);
});
