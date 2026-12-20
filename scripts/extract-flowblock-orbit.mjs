// Optional offline step. Run only from the pinned, trusted FlowBlock checkout
// with its locked dependencies installed. The site build never executes it.
// TSX_DISABLE_CACHE=1 node --import tsx /path/to/site/scripts/extract-flowblock-orbit.mjs > flow-sides.json
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const git = (...args) => execFileSync("git", ["--no-optional-locks", ...args], { encoding: "utf8" }).trim();
const source = git("rev-parse", "HEAD");
const fixture = "tests/planner-repair.test.ts";
const receipt = "training/results/public-video-workflow-2026-10-30.json";
assert.equal(source, "a531a8337b75d77b8474735ed4657197ac637c4b", "Expected the reviewed FlowBlock checkout");
assert.equal(git("status", "--porcelain", "--", "src/domain", fixture, receipt), "");

async function domain(name) {
  const imported = await import(pathToFileURL(resolve("src/domain", name + ".ts")));
  return imported.default ?? imported;
}
const { defaultScene, defaultGear, defaultIntent } = await domain("defaults");
const { engineVersion: engine } = await domain("contracts");
const { compilePlan } = await domain("engine");
const { boxCorners, segmentPolygonDistance, degrees } = await domain("geometry");

// Recreate blockedFrontOrbit at tests/planner-repair.test.ts:101–128 without
// executing its test runner or importing its remote planner.
const scene = {
  ...defaultScene,
  id: "blocked-front-orbit-regression",
  obstacles: [...defaultScene.obstacles, {
    id: "equipment-case", name: "Fixed equipment case", center: { x: 0, z: 2.8 },
    width: .45, depth: .45, height: .6, baseHeight: 0, yawDeg: 0,
  }],
};
const gear = { ...defaultGear, lens: { kind: "equivalent", focalLengthMm: 24 } };
const intent = {
  ...defaultIntent, framing: "wide", durationSeconds: 5,
  brief: "Check the default quarter-orbit, preserving its 45-degree rightward movement; a different viewing side is permitted.",
};
const { cameraRadius, operatorRadius, operatorOffset } = gear;
const margin = scene.measurementUncertainty + gear.uncertaintyMargin;
const box = ({ center: { x, z }, width, depth, height, baseHeight, yawDeg }) =>
  ({ x, z, width, depth, height, baseHeight, yawDeg });
const [table, ...rest] = scene.obstacles;
assert.equal(table.id, "table");
const obstacles = rest.map(b => ({ key: b.id, ...box(b) }));
const footprints = [scene.subject, ...scene.obstacles].map(boxCorners);

// Test the actual pose, including uncertainty. The engine separately checks
// continuous travel between poses. Its violation time marks a segment start.
const hit = (point, radius) => footprints.some(polygon =>
  segmentPolygonDistance(point, point, polygon) <= radius + margin + 1e-9);

const plans = [["right", 45], ["center", 0], ["left", -45]].map(([side, bearing]) => {
  const plan = compilePlan(scene, gear, intent, "quarter-orbit", bearing === 0 ? {} : { bearingDeg: bearing });
  assert.equal(plan.keyframes.length, 41);
  assert.equal(plan.path.kind, "arc");
  assert.equal(degrees(plan.path.sweepAngle), 45);
  const { valid, minClearance, checkedSegments } = plan.validation;
  const violations = plan.validation.violations.map(({ code, obstacleId, timeSeconds }) => {
    assert.match(code, /^(operator|camera)_obstacle$/);
    assert.ok(obstacles.some(b => b.key === obstacleId));
    return { body: code.split("_")[0], obstacle: obstacleId, seconds: timeSeconds };
  });
  const poses = plan.keyframes.map(({ timeSeconds, position, operator, framingBox, projectionValid }) => {
    assert.ok(projectionValid);
    const { centerX, centerY, width, height } = framingBox;
    return {
      seconds: timeSeconds, bearing: degrees(Math.atan2(position.x, position.z)),
      cameraX: position.x, cameraZ: position.z, operatorX: operator.x, operatorZ: operator.z,
      centerX: centerX * 640, centerY: centerY * 360, width: width * 640, height: height * 360,
      cameraHit: hit(position, cameraRadius), operatorHit: hit(operator, operatorRadius),
    };
  });
  return { side, bearing, radius: plan.path.radius, valid, minClearance, checkedSegments, violations, poses };
});

// The integration run compared the two side views. The center view is a
// separate regression case. All 123 poses above are fresh engine outputs.
const { planning } = JSON.parse(git("show", "HEAD:" + receipt));
assert.deepEqual(plans.map(p => p.valid), [false, false, true]);
assert.equal(plans[0].bearing, planning.rejectedBearingDegrees);
assert.equal(plans[2].bearing, planning.selectedBearingDegrees);
assert.equal(plans[2].radius, planning.radiusMeters);
assert.equal(plans[2].minClearance, planning.minimumModeledClearanceMeters);
assert.equal(intent.durationSeconds, planning.durationSeconds);
assert.equal(intent.cameraHeight, planning.cameraHeightMeters);
assert.equal(planning.signedSweepDegrees, 45);

// Only allowlisted geometry crosses the boundary. No media or trace records.
const data = {
  version: 1, source, engine, fixture, cameraHeight: intent.cameraHeight,
  focalLengthMm: gear.lens.focalLengthMm, durationSeconds: intent.durationSeconds,
  sweepDegrees: 45, cameraRadius, operatorRadius, operatorOffset, margin,
  table: box(table), bottle: box(scene.subject), obstacles, boundary: scene.boundary, plans,
};
console.log(JSON.stringify(data, (_key, value) => typeof value === "number" ? Number(value.toFixed(7)) : value));
