import assert from "node:assert/strict";
import test from "node:test";

import {
  assertLighthouseAssetLoaded,
  evaluateLighthouseBudget,
  selectMedianLighthouseResult,
} from "../scripts/lib/lighthouse-statistics.mjs";

function sample(score, id) {
  return {
    id,
    lhr: { categories: { performance: { score } } },
  };
}

test("Lighthouse release budgets select the median performance run", () => {
  const selected = selectMedianLighthouseResult([
    sample(0.89, "low"),
    sample(0.93, "high"),
    sample(0.91, "median"),
  ]);
  assert.equal(selected.id, "median");
});

test("Lighthouse median selection is stable for tied scores", () => {
  const selected = selectMedianLighthouseResult([
    sample(0.9, "first"),
    sample(0.9, "second"),
    sample(0.9, "third"),
  ]);
  assert.equal(selected.id, "second");
});

test("Lighthouse median selection rejects invalid sample sets", () => {
  assert.throws(() => selectMedianLighthouseResult([]), /odd, non-empty/u);
  assert.throws(
    () => selectMedianLighthouseResult([sample(0.9, "one"), sample(0.91, "two")]),
    /odd, non-empty/u,
  );
  assert.throws(
    () => selectMedianLighthouseResult([sample(0.9, "one"), sample(null, "bad"), sample(0.91, "two")]),
    /no finite performance score/u,
  );
  for (const score of [-0.01, 1.01]) {
    assert.throws(() => selectMedianLighthouseResult([sample(score)]), /out-of-range/u);
  }
});

function audit(performance) {
  const ms = (numericValue) => ({ numericValue, numericUnit: "millisecond" });
  return {
    lhr: {
      categories: {
        performance: { score: performance },
        accessibility: { score: 0.9 },
        "best-practices": { score: 0.9 },
        seo: { score: 0.9 },
      },
      audits: {
        "cumulative-layout-shift": { numericValue: 0.1 },
        "first-contentful-paint": ms(2500),
        "largest-contentful-paint": ms(3500),
        "total-blocking-time": ms(300),
      },
    },
  };
}

test("only the exact Play route can score 85–89 in performance, with a warning", () => {
  for (const score of [0.85, 0.87, 0.89]) {
    const { failures, warning } = evaluateLighthouseBudget("/play", audit(score));
    assert.deepEqual(failures, []);
    assert.match(warning, /below the 0.9 target/u);
  }
  assert.match(evaluateLighthouseBudget("/play", audit(0.84)).failures[0], /performance/u);
  for (const route of ["/", "/work", "/sources", "/privacy", "/play/", "/play/rig", "/play?view=directory"]) {
    assert.match(evaluateLighthouseBudget(route, audit(0.89)).failures[0], /performance/u);
    const other = audit(0.9);
    other.lhr.audits = { "cumulative-layout-shift": { numericValue: 0.1 } };
    assert.deepEqual(evaluateLighthouseBudget(route, other).failures, []);
  }
});

test("Play keeps the other category floors and layout budget", () => {
  for (const category of ["accessibility", "best-practices", "seo"]) {
    for (const score of [0.89, undefined, NaN, Infinity]) {
      const result = audit(0.85);
      result.lhr.categories[category].score = score;
      assert.ok(evaluateLighthouseBudget("/play", result).failures[0].includes(category));
    }
  }
  for (const value of [0.101, -1, undefined, NaN, Infinity]) {
    const result = audit(1);
    result.lhr.audits["cumulative-layout-shift"].numericValue = value;
    assert.match(evaluateLighthouseBudget("/play", result).failures[0], /CLS/u);
  }
});

test("Play enforces loading and blocking limits on the median navigation, even above target", () => {
  for (const score of [0.85, 0.9, 0.95]) {
    const median = audit(score);
    const selected = selectMedianLighthouseResult([audit(0.99), median, audit(0.84)]);
    const { summary, failures, warning } = evaluateLighthouseBudget("/play", selected);
    assert.deepEqual(failures, []);
    assert.deepEqual([summary.fcpMs, summary.lcpMs, summary.tbtMs], [2500, 3500, 300]);
    if (score >= 0.9) assert.equal(warning, null);
    for (const id of ["first-contentful-paint", "largest-contentful-paint", "total-blocking-time"]) {
      const measurement = median.lhr.audits[id];
      for (const value of [measurement.numericValue + 0.1, undefined, NaN, Infinity, -1, "0"]) {
        measurement.numericValue = value;
        assert.ok(evaluateLighthouseBudget("/play", selected).failures[0].includes(id));
      }
      measurement.numericValue = 0;
      measurement.numericUnit = "second";
      assert.ok(evaluateLighthouseBudget("/play", selected).failures[0].includes(id));
      measurement.numericUnit = "millisecond";
      assert.deepEqual(evaluateLighthouseBudget("/play", selected).failures, []);
    }
  }
});

test("Room performance evidence requires a successful exact first-party 3D asset request", () => {
  const url = "http://127.0.0.1:4174/assets/play/diorama.test.glb";
  const result = (items) => ({ lhr: { audits: { "network-requests": { details: { items } } } } });
  assert.doesNotThrow(() => assertLighthouseAssetLoaded(result([{ url, statusCode: 200 }]), url));
  for (const items of [[], [{ url, statusCode: 404 }], [{ url: url.replace("127.0.0.1:4174", "example.com"), statusCode: 200 }]]) {
    assert.throws(() => assertLighthouseAssetLoaded(result(items), url), /static fallback is not runtime performance evidence/);
  }
  assert.throws(() => assertLighthouseAssetLoaded({}, url), /did not load/);
});
