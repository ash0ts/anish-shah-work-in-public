// Run scripts/extract-flowblock-orbit.mjs separately in the pinned FlowBlock
// checkout. The website imports only the resulting reviewed JSON as data.
// node scripts/export-play-orbit.mjs path/to/flow-sides.json > content/presentation/play-orbit.v1.json
import { readFile } from "node:fs/promises";
import { orbitProjection } from "./lib/play-orbit-projection.mjs";

const raw = await readFile(process.argv[2], "utf8");
process.stdout.write(JSON.stringify(orbitProjection(raw), null, 2) + "\n");
