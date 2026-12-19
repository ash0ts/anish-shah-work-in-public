import assert from "node:assert/strict";

// The offline player also emits scenery and lighting paths. Keep only the
// reviewed frame fields in their original order for the existing digest.
// Never evaluate the embedded script or serialize newly added source fields.
const keys = ["time", "x", "z", "height", "camera", "operator", "box", "bottle", "label"];

export function orbitProjection(html) {
  const matches = [...html.matchAll(/\}\)\((\[\{[^<]*?\}\])\);<\/script>/gu)];
  assert.equal(matches.length, 1, "Expected one FlowBlock orbit projection");
  const frames = JSON.parse(matches[0][1]);
  assert.ok(frames.every(frame => keys.every(key => Object.hasOwn(frame, key))),
    "Missing a reviewed FlowBlock frame field");
  return JSON.stringify(frames, keys);
}
