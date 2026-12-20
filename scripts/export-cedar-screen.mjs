// Run from the site with a local GI Scenario Studio checkout. Read the exact
// public commit linked from Cedar Trace, even if the checkout has newer edits.
// node scripts/export-cedar-screen.mjs /path/to/gi-scenario-studio [--write]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import samples from "../content/presentation/play-projects.v1.json" with { type: "json" };

const { cedar } = samples;
const { limits } = cedar;
const output = new URL("../content/presentation/play-cedar-screen.v1.json", import.meta.url);
const [checkout, mode, ...extra] = process.argv.slice(2);
assert(checkout && (!mode || mode === "--write") && !extra.length, "Expected a Git checkout and optional --write");
const path = "apps/desktop/src/data/guidedFixture.json";
assert.match(cedar.source, /^[a-f0-9]{40}$/);
assert.equal(cedar.href, `https://github.com/ash0ts/gi-scenario-studio/blob/${cedar.source}/${path}`);
function readPinned(file) {
  return execFileSync("git", ["-C", checkout, "show", `${cedar.source}:${file}`], { maxBuffer: 3_000_000 });
}
const bytes = readPinned(path);
const fixture = JSON.parse(bytes.toString("utf8"));
assert.equal(fixture.fixture_id, "cedar_trace_exact_v2");
const base = new Map(fixture.baseline.runs.map(row => [row.storm_id, row.metrics]));
assert.equal(base.size, 4);
const volume = runs => runs.reduce((sum, r) => sum + r.outfall_volume_million_gallons, 0);
const baseVolume = volume([...base.values()]);
const basis = fixture.cost_basis;
const rate = basis.real_discount_rate_percent / 100;
const years = basis.analysis_horizon_years;
assert.equal(years, 30);
const annuity = rate ? (1 - (1 + rate) ** -years) / rate : years;
const prices = new Map(Object.entries(basis.unit_costs_thousand_usd).map(([key, unit]) => {
  const replacements = unit.replacement_years.reduce((sum, t) => sum + unit.replacement / (1 + rate) ** t, 0);
  return [key, 1000 * (unit.capex + unit.annual_om * annuity + replacements)];
}));

function evaluate(id, units, runs) {
  assert.deepEqual(runs.map(run => run.storm_id), [...base.keys()], id);
  const cost = Object.entries(units).reduce((sum, [key, n]) => sum + prices.get(key) * n, 0);
  const reduction = 100 * (1 - volume(runs) / baseVolume);
  const peaks = runs.map(run => run.outfall_peak_cfs - base.get(run.storm_id).outfall_peak_cfs);
  const accepted = runs.filter(run => run.qa_status === "accepted").length;
  const passes = accepted === 4 && reduction >= limits.minimumReductionPercent &&
    Math.max(...peaks) <= limits.maximumPeakIncreaseCfs;
  return { cost, reduction, peaks, accepted, passes };
}

// The exhaustive universe includes one baseline and all 220 guided designs.
// Verify the shared model, prices and storms before applying the same screen.
const benchmarkPath = "benchmarks/exhaustive_exact/dataset.json";
const benchmarkBytes = readPinned(benchmarkPath);
const benchmark = JSON.parse(benchmarkBytes.toString("utf8"));
assert.equal(benchmark.dataset_id, "cedar-trace-exhaustive-exact-v2");
assert.equal(benchmark.solver.sha256, fixture.solver.sha256);
for (const key of ["source_model_sha256", "candidate_slots", "cost_basis", "storms"]) {
  assert.deepEqual(benchmark[key], fixture[key], key);
}
const [baseline, ...alternatives] = benchmark.rows;
const slots = benchmark.candidate_slots;
assert.equal(baseline.design_id, "baseline");
assert.deepEqual(baseline.vector, slots.map(() => 0));
assert.deepEqual(baseline.runs.map(run => run.storm_id), [...base.keys()]);
for (const run of baseline.runs) {
  const original = base.get(run.storm_id);
  assert.equal(run.outfall_peak_cfs, original.outfall_peak_cfs);
  assert.equal(run.outfall_volume_million_gallons, original.outfall_volume_million_gallons);
}
const vectors = new Map(benchmark.rows.map(row => [row.vector.join(","), row]));
assert.equal(vectors.size, benchmark.rows.length);
assert.equal(vectors.size, slots.reduce((count, slot) => count * (slot.max_additional_units + 1), 1));
const exhaustive = alternatives.map(({ design_id, vector, runs }) => {
  assert.equal(vector.length, slots.length);
  const units = Object.fromEntries(slots.map(({ slot_id, max_additional_units }, i) => {
    assert(Number.isInteger(vector[i]) && vector[i] >= 0 && vector[i] <= max_additional_units);
    return [slot_id, vector[i]];
  }));
  return evaluate(design_id, units, runs);
});
assert.equal(exhaustive.length, 699);

const guidedVectors = new Set();
const rows = fixture.alternatives.map((row, i) => {
  const { id, storm_runs: runs } = row;
  assert.equal(id, `ALT-${String(i + 1).padStart(3, "0")}`);
  const vector = slots.map(slot => row.additional_units[slot.slot_id]);
  const match = vectors.get(vector.join(","));
  assert(match && match !== baseline, id);
  guidedVectors.add(match);
  for (const [j, run] of runs.entries()) {
    assert.equal(base.get(run.storm_id).outfall_peak_cfs, run.baseline_outfall_peak_cfs, id);
    for (const key of ["input_sha256", "outfall_peak_cfs", "outfall_volume_million_gallons", "qa_status"]) {
      assert.equal(run[key], match.runs[j][key], id);
    }
  }
  const { cost, reduction, peaks, accepted, passes } = evaluate(id, row.additional_units, runs);
  const retained = row.artifact_availability.retained_run_sets === 4;
  const eligible = passes && cost <= limits.maximumCostThousandUSD * 1000;
  assert.equal(eligible, row.screening.meets_all_rules, id);
  assert.equal(Number((cost / 1000).toFixed(2)), row.present_value_cost_thousand_usd, id);
  assert.equal(Number(reduction.toFixed(2)), row.outfall_volume_reduction_percent, id);
  if (retained) {
    assert.deepEqual(cedar.designs.find(plan => plan.id === id), {
      id, costUSD: Math.round(cost / 10) * 10, reduction: Number(reduction.toFixed(2)),
      peakChanges: peaks.map(v => Number(v.toFixed(2))), accepted, eligible,
    });
  }
  return { id, cost, reduction, passes, retained, units: row.additional_units, peaks };
});
assert.equal(rows.length, 220);
assert.equal(guidedVectors.size, rows.length);
assert.equal(rows.filter(row => row.retained).length, cedar.designs.length);

// Eligibility uses the reconstructed, unrounded values. Export the five
// answers and the figures needed for the four examples and their comparison.
const screens = [100000, 185000, limits.maximumCostThousandUSD * 1000, 225000, 365000].map(budgetUSD => ({
  budgetUSD, qualifying: rows.filter(r => r.passes && r.cost <= budgetUSD).map(r => r.id),
  benchmarkPassing: exhaustive.filter(r => r.passes && r.cost <= budgetUSD).length,
}));
const qualifying = new Set(screens.flatMap(s => s.qualifying));
const designs = rows.filter(r => r.retained || qualifying.has(r.id)).map(r => ({
  id: r.id, costUSD: Math.round(r.cost), reduction: Number(r.reduction.toFixed(3)), retained: r.retained,
}));
// Preserve the four room signals, then show the overlooked plan from the
// opening budget. Its recorded peak metrics exist even without the run files.
const illustrated = [...cedar.designs.map(plan => plan.id), ...screens[1].qualifying];
assert.equal(new Set(illustrated).size, 5);
const illustrations = illustrated.map(id => {
  const { units, peaks } = rows.find(row => row.id === id);
  return {
    id, beds: units.S1_BIO, pavement: units.S1_PP, gardens: units.S2_RG,
    barrels: units.S2_RB, peakChanges: peaks.map(value => Number(value.toFixed(2))),
  };
});
const result = {
  version: 1, source: cedar.source, sha256: createHash("sha256").update(bytes).digest("hex"),
  benchmark: {
    path: benchmarkPath, sha256: createHash("sha256").update(benchmarkBytes).digest("hex"),
    designCount: exhaustive.length,
  },
  designCount: rows.length, horizonYears: years, screens, designs, illustrations,
};
const json = JSON.stringify(result, null, 2) + "\n";
if (mode === "--write") writeFileSync(output, json);
else assert.equal(readFileSync(output, "utf8"), json, "Cedar Trace screen changed");
