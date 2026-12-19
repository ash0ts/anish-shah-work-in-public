import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { builds, change, limit } from "../components/play/rooftops/Commander.deck.ts";

// Original fictional fixture in visual-2026/tabletop/build.py.
// SHA-256 030d1f62dca1efa5317e666d0b28823a65a95bebf626dbe86f358870aad87a84.
test("the four builds count Signal Bell once and omit commander and land from the curve", () => {
  assert.equal(limit, 1600);
  assert.deepEqual(builds.map(({ held, curve, price }) => [
    held.size, curve.join(""), price("listed").known, price("listed").balance,
  ]), [
    [5, "111000", 800, 800],
    [7, "121100", 1150, 450],
    [7, "111110", 1700, -100],
    [8, "121110", 1825, -225],
  ]);
  assert.deepEqual([...builds[3].held], ["wickkeeper", "oilbank", "scout", "shed", "keeper", "tender", "bell", "lamp"]);
});

test("adding and undoing packages in either order only charges or refunds unshared cards", () => {
  assert.deepEqual(builds.map((_, index) => [change(index, "support"), change(index, "watch")]), [
    [350, 900], [-350, 675], [125, -900], [-125, -675],
  ]);
});

test("an unknown Wickkeeper price never implies a free commander or a known balance", () => {
  for (const [index, known] of [375, 725, 1275, 1400].entries()) {
    assert.deepEqual(builds[index].price("free"), { known, balance: 1600 - known });
    assert.deepEqual(builds[index].price("missing"), { known, balance: null });
  }
});

test("Wickkeeper uses only the reviewed local cut-paper drawing", async () => {
  // visual-2026/tabletop/art.py, art0 with gradients and fir tree only.
  // SHA-256 d52a69e93e309ebf8e69e6496e1207d075e39676ced9d1bd1430f17cb789283f.
  const art = await readFile(new URL("../public/assets/play/projects/wickkeeper.svg", import.meta.url), "utf8");
  assert.equal(createHash("sha256").update(art).digest("hex"), "6c533c3b64b70e5e452eac803b148aeac7cf53e0d91f1a41c46acda0c02c3c95");
  assert.doesNotMatch(art, /<script|<foreignObject|<image|<style|<animate|<set|on\w+=|href="(?!#fir")|url\((?!#)/i);
});
