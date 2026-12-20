import assert from "node:assert/strict";
import test from "node:test";
import comparison from "../content/presentation/play-cedar-screen.v1.json" with { type: "json" };
import samples from "../content/presentation/play-projects.v1.json" with { type: "json" };

const { cedar } = samples;
const { screens, designs, designCount } = comparison;
const retained = designs.filter(row => row.retained);

test("the neighborhood shows only additional treatment units, including the overlooked design", () => {
  assert.equal(comparison.horizonYears, 30);
  assert.deepEqual(comparison.illustrations.map(({ id, beds, pavement, gardens, barrels }) =>
    [id, beds, pavement, gardens, barrels]), [
    ["ALT-017", 0, 0, 1, 6],
    ["ALT-207", 0, 3, 2, 6],
    ["ALT-109", 1, 3, 2, 6],
    ["ALT-014", 4, 3, 4, 5],
    ["ALT-006", 1, 3, 1, 3],
  ]);
  assert.deepEqual(comparison.illustrations.map(plan => plan.peakChanges), [
    ...cedar.designs.map(plan => plan.peakChanges), [-0.73, -1.35, -0.07, -0.06],
  ]);
});

test("Cedar Trace keeps the full screen and four examples on the linked synthetic fixture", () => {
  assert.equal(comparison.version, 1);
  assert.equal(comparison.source, cedar.source);
  assert.equal(comparison.sha256, "65eff394a0a59cc3b47053c7134beb3816200c107400fc2c42a8dbc962073984");
  assert.equal(designCount, 220);
  assert.equal(retained.length, 4);
  assert.equal(designs.length, 39);
  assert.deepEqual(screens.map(row => row.budgetUSD), [100000, 185000, cedar.limits.maximumCostThousandUSD * 1000, 225000, 365000]);

  // The teaching export rounds costs to $10 and volume changes to two places.
  // The new comparison uses dollars and three places from the same source.
  for (const plan of cedar.designs) {
    const row = retained.find(row => row.id === plan.id);
    assert.ok(row);
    assert.ok(Math.abs(row.costUSD - plan.costUSD) <= 5);
    assert.ok(Math.abs(row.reduction - plan.reduction) <= 0.005);
    assert.equal(plan.accepted, 4);
  }
});

test("only the design without full files passes at $185k and a retained option joins at $200k", () => {
  assert.deepEqual(screens.slice(1, 3).map(screen => screen.qualifying), [["ALT-006"], ["ALT-006", "ALT-207"]]);
  assert.deepEqual(designs.filter(row => screens[1].qualifying.includes(row.id)), [
    { id: "ALT-006", costUSD: 182114, reduction: 6.016, retained: false },
  ]);
  assert.deepEqual(designs.find(row => row.id === "ALT-207"), {
    id: "ALT-207", costUSD: 190246, reduction: 6.417, retained: true,
  });
});

test("all five budgets use the original 220-design screen and the same four retained storm examples", () => {
  assert.deepEqual(screens.map(screen => screen.qualifying.length), [0, 1, 2, 8, 38]);
  assert.deepEqual(screens.map(screen => retained.filter(row => screen.qualifying.includes(row.id)).length),
    [0, 0, 1, 2, 3]);
  for (const { budgetUSD, qualifying } of screens) {
    const eligible = designs.filter(row =>
      row.costUSD <= budgetUSD && row.reduction >= cedar.limits.minimumReductionPercent);
    assert.deepEqual(qualifying, eligible.map(row => row.id));
    const detailed = cedar.designs.filter(plan =>
      plan.costUSD <= budgetUSD &&
      plan.reduction >= cedar.limits.minimumReductionPercent &&
      plan.peakChanges.every(change => change <= cedar.limits.maximumPeakIncreaseCfs),
    );
    assert.deepEqual(qualifying.filter(id => retained.some(row => row.id === id)), detailed.map(plan => plan.id).sort());
  }
});

test("the exhaustive benchmark excludes the baseline and includes all qualifying guided designs", () => {
  assert.deepEqual(comparison.benchmark, {
    path: "benchmarks/exhaustive_exact/dataset.json",
    sha256: "421a7f3aad4364b874bca58b3557e6ff1588fc8f770c6b6e2c7293ec2c00a43b",
    designCount: 699,
  });
  assert.deepEqual(screens.map(screen => screen.benchmarkPassing), [0, 5, 12, 30, 121]);
  for (const { benchmarkPassing, qualifying } of screens) {
    assert.ok(benchmarkPassing >= qualifying.length && benchmarkPassing <= comparison.benchmark.designCount);
  }
});
