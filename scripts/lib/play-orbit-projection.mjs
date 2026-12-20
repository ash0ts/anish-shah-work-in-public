import assert from "node:assert/strict";
import { createHash } from "node:crypto";

// The standalone extractor emits only authored room geometry and framing.
// Pin all of it, including nested fields, before accepting any external data.
const reviewed = "c5abf93414c5c86bf6f823ccd51d224f78ea51bf4a09df887469a8da329e66b9";

export function orbitProjection(input) {
  const raw = input.trim();
  assert.equal(createHash("sha256").update(raw).digest("hex"), reviewed,
    "Unreviewed FlowBlock export. Recheck the fixture, three paths and 123 poses.");
  const { version, ...projection } = JSON.parse(raw);
  return { version, id: "orbit", ...projection };
}
