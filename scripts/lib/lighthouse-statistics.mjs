export const lighthouseCategories = ["performance", "accessibility", "best-practices", "seo"];
const targetScore = 0.9;
const playPerformanceFloor = 0.85;
const playTimings = [
  ["first-contentful-paint", "fcpMs", 2500],
  ["largest-contentful-paint", "lcpMs", 3500],
  ["total-blocking-time", "tbtMs", 300],
];

export function selectMedianLighthouseResult(results) {
  if (!Array.isArray(results) || results.length === 0 || results.length % 2 === 0) {
    throw new Error("Lighthouse median selection requires an odd, non-empty sample set.");
  }

  const ranked = results.map((result, index) => {
    const score = result?.lhr?.categories?.performance?.score;
    if (typeof score !== "number" || !Number.isFinite(score)) {
      throw new Error(`Lighthouse sample ${index + 1} has no finite performance score.`);
    }
    if (score < 0 || score > 1) {
      throw new Error(`Lighthouse sample ${index + 1} has an out-of-range performance score.`);
    }
    return { index, result, score };
  });

  ranked.sort((left, right) => left.score - right.score || left.index - right.index);
  return ranked[Math.floor(ranked.length / 2)].result;
}

// Use one actual navigation for every budget. Independent medians could hide
// a slow load on the run that earned the selected performance score.
export function evaluateLighthouseBudget(route, result) {
  const summary = {};
  const failures = [];
  const isPlay = route === "/play";
  for (const category of lighthouseCategories) {
    const score = result.lhr.categories[category]?.score;
    const floor = isPlay && category === "performance" ? playPerformanceFloor : targetScore;
    summary[category] = score;
    if (!Number.isFinite(score) || score < floor || score > 1) {
      failures.push(`${category} score ${score ?? "missing"} outside [${floor}, 1]`);
    }
  }

  const audits = result.lhr.audits;
  summary.cls = audits?.["cumulative-layout-shift"]?.numericValue;
  if (!Number.isFinite(summary.cls) || summary.cls < 0 || summary.cls > 0.1) {
    failures.push(`CLS ${summary.cls ?? "missing"} outside [0, 0.1]`);
  }
  if (isPlay) {
    for (const [id, key, limit] of playTimings) {
      const audit = audits?.[id];
      const value = audit?.numericValue;
      summary[key] = value;
      if (audit?.numericUnit !== "millisecond" || !Number.isFinite(value) || value < 0 || value > limit) {
        failures.push(`${id} must be 0–${limit} ms, got ${value ?? "missing"} ${audit?.numericUnit ?? ""}`.trim());
      }
    }
  }
  const warning = isPlay && summary.performance >= playPerformanceFloor && summary.performance < targetScore
    ? `Performance ${summary.performance} is below the ${targetScore} target.`
    : null;
  return { summary, failures, warning };
}

export function assertLighthouseAssetLoaded(result, assetUrl) {
  const requests = result?.lhr?.audits?.["network-requests"]?.details?.items ?? [];
  if (!requests.some(({ url, statusCode }) => url === assetUrl && statusCode >= 200 && statusCode < 300)) {
    throw new Error("Lighthouse Room audit did not load its 3D asset; a static fallback is not runtime performance evidence.");
  }
}
