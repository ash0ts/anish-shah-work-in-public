import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { applyPortfolioUpdates } from "../scripts/content/updates.mjs";
import { buildPublicMetrics } from "../scripts/content/metrics.mjs";

const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
const bundle = read("../content/public/anish-content.public.v1.json");
const updates = read("../content/curation/portfolio-updates.v1.json");
const curation = read("../content/curation/content-v1.1.json");
const groups = read("../content/curation/work-groups.v1.json");
const claims = read("../content/curation/public-claim-upgrades.v1.json");
const hash = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const newSlugs = [
  "aria", "agent-lens-evaluation", "your-agent-learned-to-cheat",
  "autoresearch-labs", "rl-fine-tuning-workshop", "demo-generation-tooling",
  "wandb-sdk-autologging", "hermes-otel-weave", "applied-ml-notebooks",
  "weave-developer-cookbooks", "aria-support-desk-labs", "forge-workshop-kit",
  "harness2-reproduction", "gemma-f1-radio", "riemann-paper-dependencies",
  "looped-transformer-analysis", "streamlit-ml-workflows", "spacy-projects-wandb",
  "activeloop-llm-training", "numenta-llm-meetup", "nj-ai-hub-forge-challenge",
  "forge-winter-tips", "reproducible-ml-workflows", "deployment-first-deep-learning",
  "university-ml-competitions", "guest-ml-teaching", "snowflake-build-code-llama",
  "unlock-mlops", "gtc-agentic-ai-traceability", "masterclass-executive-ai-lab", "openfold-neurips",
];

test("portfolio reviews add thirty-one projects without duplicating observations", () => {
  assert.equal(bundle.workGroups.length, 108);
  assert.equal(bundle.items.length, 250);
  assert.deepEqual(
    bundle.workGroups.filter(({ id }) => id.startsWith("group:portfolio:")).map(({ slug }) => slug).sort(),
    [...newSlugs].sort(),
  );
  for (const item of updates.items) {
    assert.equal(bundle.workGroups.filter(({ itemIds }) => itemIds.includes(item.id)).length, 1);
  }
  for (const [slug, observations] of [["aria", 3], ["agent-lens-evaluation", 2], ["autoresearch-labs", 1]]) {
    assert.equal(bundle.workGroups.find((group) => group.slug === slug).itemIds.length, observations);
  }
});

test("the poster is a presentation and the Keras notebook stays in its collection", () => {
  const groupFor = (id) => bundle.workGroups.find((group) => group.itemIds.includes(id));
  const poster = bundle.items.find(({ slug }) => slug === "openfold-neurips");
  assert.equal(poster.date.start, "2022-12-02");
  assert.equal(poster.role, "Poster presenter");
  assert.deepEqual(poster.urls, []);
  assert(poster.evidenceIds.includes("evidence:methodology:owner-reviewed-work"));
  assert.equal(groupFor(poster.id).bucket, "talks-programs");
  const keras = bundle.items.find(({ slug }) => slug === "keras-image-captioning");
  assert.equal(groupFor(keras.id).slug, "applied-ml-notebooks");
  assert.equal(keras.urls[0].url, "https://github.com/ash0ts/keras-image-captioning-wandb");
  assert.equal(keras.date.basis, "unknown");
});

test("the Weave pull request counts once and the Groq recording is a video", () => {
  const cookbook = bundle.items.filter((item) =>
    item.urls.some(({ url }) => url === "https://github.com/wandb/weave/pull/2089"));
  assert.deepEqual(cookbook.map(({ id }) => id), ["item:fp-0169"]);
  assert.equal(bundle.evidence.find(({ url }) => url === "https://youtu.be/B70jJYPVAzE").kind, "video");
});

test("the corrected inventory retains the original canonical IDs and route slugs", () => {
  assert.equal(hash(bundle.items.filter(({ id }) => !id.startsWith("item:up-"))),
    "ce91b9c85a94b9c4f524883abd5299481c2f39d860399604f50ab6f62daba536");
  assert.equal(hash(bundle.workGroups.filter(({ id }) => !id.startsWith("group:portfolio:")).map(({ id, slug }) => [id, slug]).sort()),
    "a1e5789f8ce7966b82bbdfb97bb63f4b698a514a8fd00527c376c5c92f0fe946");
  assert.equal(hash(bundle.entities.filter(({ id }) => !id.includes("-up-")).map(({ id, slug, primaryItemId }) => [id, slug, primaryItemId]).sort()),
    "c388e8af91bcba46ee2cc85dc83982c2b06f61e3ab726134943bfd06cc40c342");
  assert.equal(bundle.workGroups.find(({ slug }) => slug === "wandb-mcp-server").period.start, "2026-05-21");
  const originalEvidence = bundle.evidence.filter(({ capturedAt, id }) => !["2026-10-22", updates.reviewedAt].includes(capturedAt) && id !== "evidence:methodology:owner-reported-metrics");
  assert.equal(originalEvidence.length, 189);
  assert.equal(hash(originalEvidence), "35deb711d84e8e7be6967efef29a2e6f490bd5cdffdf2c1f6b8ffd3978eab6c7");
});

test("nonpublic materials have owner-reviewed provenance, no private link, and an honest status", () => {
  for (const slug of ["autoresearch-labs", "rl-fine-tuning-workshop", "demo-generation-tooling"]) {
    const group = bundle.workGroups.find((entry) => entry.slug === slug);
    const item = bundle.items.find(({ id }) => id === group.itemIds[0]);
    assert.deepEqual(item.urls, []);
    assert(item.evidenceIds.includes("evidence:methodology:owner-reviewed-work"));
    assert.match(item.status, /curriculum|internal tooling/i);
  }
  const text = JSON.stringify(updates);
  assert.doesNotMatch(text, /github\.com\/(?:wandb\/(?:core|ai-sidequests|demo_gen)|ash0ts\/workshop)(?:\/|")/i);
  assert.doesNotMatch(text, /slack\.com|hex\.tech|notion\.|\/Users\/|[\w.+-]+@[\w.-]+\.[a-z]{2,}/i);
  assert.doesNotMatch(text.replace("https://github.com/LorenzoWandB/PatchPilot-MasterClass", ""), /PatchPilot|Hill Climb|sourcing.agent|7\.9\/10|14.responses/i);
  assert.match(bundle.items.find(({ id }) => id === "item:up-0002").role, /published byline: The CoreWeave Team/);
  assert.match(bundle.items.find(({ id }) => id === "item:up-0006").role, /co-instructor with Lorenzo/);
});

test("merge and article-update dates never masquerade as publication or delivery", () => {
  const item = (id) => bundle.items.find((entry) => entry.id === id);
  assert.equal(item("item:up-0006").date.basis, "event_date");
  assert.equal(item("item:up-0006").date.start, "2026-10-01");
  assert.equal(item("item:up-0002").date.basis, "publication_date");
  for (const id of ["item:up-0004", "item:up-0005", "item:up-0007", "item:up-0009", "item:up-0010"]) {
    assert.equal(item(id).date.basis, "unknown");
    assert.match(item(id).status, /updated|merged/i);
  }
  assert.equal(item("item:up-0008").date.precision, "year");
  assert.equal(bundle.generatedAt, "2026-12-28T00:00:00.000Z");
  assert.equal(updates.reviewedAt, "2026-12-18");
  assert.equal(bundle.sourceSnapshots.find(({ id }) => id === "snapshot:public-claims-review").capturedAt, "2026-11-15");
  const previousEvidence = new Set(item("item:up-0002").evidenceIds);
  assert.equal(bundle.evidence.find(({ id }) => previousEvidence.has(id)).capturedAt, "2026-10-22");
});

test("owner-validated October measures keep units, windows, limits, and dated source history", () => {
  assert.equal(updates.metricObservations.filter(({ date_recorded }) => date_recorded === "2026-10-22").length, 5);
  assert.equal(bundle.metrics.length, 19);
  const current = bundle.metrics.filter(({ id }) => id.endsWith(":2026-10-22"));
  assert.deepEqual(current.map(({ displayValue }) => displayValue).sort(), ["76%", "70%", "≈4,800", "30"].sort());
  const calls = claims.claims.find(({ id }) => id === "metric:project:wandb-mcp-server:tool-calls:2026-10-22");
  assert.equal(calls.displayValue, "745K+", "Keep the historical observation unchanged");
  assert.equal(calls.period.end, null, "A review date must not become a measurement cutoff");
  assert.match(calls.qualifier, /not HTTP requests or sessions/);
  assert(current.filter((m) => m !== calls).every((m) => !m.displaySurfaces.includes("homepage")));
  const growth = current.find(({ displayValue }) => displayValue === "76%");
  assert.equal(growth.period.start, "2026-04-19");
  assert.equal(growth.period.end, "2026-10-10");
  assert.match(growth.qualifier, /368.5.*649.*consistent identity handling/);
  assert.match(current.find(({ displayValue }) => displayValue === "70%").qualifier, /not cohort retention/);
  assert.match(current.find(({ displayValue }) => displayValue === "≈4,800").qualifier, /not verified distinct people/);
  assert.match(current.find(({ displayValue }) => displayValue === "30").qualifier, /not a current count, customer count, endorsement/);
  assert(claims.claims.some(({ id }) => id.endsWith("tool-calls:2026-07-29")), "Retain the historical reviewed checkpoint");
  const audience = bundle.metrics.find(({ label }) => label.includes("W&B organizations"));
  assert.match(audience.qualifier, /not distinct companies or currently active accounts/);
});

test("November milestones replace only active claims and keep units, limits, and prior observations", () => {
  const current = bundle.metrics.filter(({ id }) => id.endsWith(":2026-11-14"));
  assert.equal(updates.metricObservations.length, 10);
  assert.equal(updates.metricsReviewedAt, "2026-11-15");
  assert.deepEqual(current.map(({ displayValue }) => displayValue).sort(), ["1M+", "10K+", "$8M+"].sort());
  for (const metric of current) {
    assert.deepEqual(metric.period, { start: null, end: null, asOf: "2026-11-14", label: "Owner-reviewed November 14, 2026" });
    assert.match(metric.qualifier, /review date is not a measurement cutoff/i);
    assert.equal(metric.sourceLabel, "Owner-reviewed analytics");
    assert.deepEqual(metric.publicEvidenceIds, ["evidence:methodology:internal-analytics"]);
  }
  const calls = current.find(({ displayValue }) => displayValue === "1M+");
  assert.equal(calls.key, "all_time_tool_calls");
  assert.match(calls.qualifier, /not unique users, HTTP requests, or sessions/);
  assert.match(current.find(({ displayValue }) => displayValue === "10K+").qualifier, /Enrollments, not unique learners/);
  const pipeline = current.find(({ displayValue }) => displayValue === "$8M+");
  assert.equal(pipeline.attribution, "associated");
  assert.equal(pipeline.scope, "portfolio");
  assert.match(pipeline.qualifier, /not revenue, closed ARR, or personal attribution/);
  const historical = claims.claims.filter(({ displayValue }) => ["745K+", "$4M+"].includes(displayValue));
  assert.equal(historical.length, 2);
  assert(historical.every(({ id }) => !bundle.metrics.some((metric) => metric.id === id)));
  assert.equal(bundle.metrics.find(({ key }) => key === "same_day_account_creation_share").period.asOf, "2026-07-30");
});

test("reviewed update input is additive and rejects ambiguous dates, links, and identities", () => {
  const original = JSON.stringify([curation, groups]);
  assert.equal(applyPortfolioUpdates(curation, groups, updates).curation.supplementalItems.length, 74);
  assert.equal(JSON.stringify([curation, groups]), original);
  for (const change of [
    (value) => { value.schemaVersion = "2.0"; },
    (value) => { value.reviewedAt = "today"; },
    (value) => { value.metricsReviewedAt = "today"; },
    (value) => { value.metricsReviewedAt = "2026-10-01"; },
    (value) => { delete value.metricsReviewedAt; },
    (value) => { value.metricObservations.at(-1).date_recorded = "2026-11-16"; },
    (value) => { value.privateNotes = "not allowed"; },
    (value) => { value.items.push(value.items[0]); },
    (value) => { value.items[0].dateBasis = "release"; },
    (value) => { value.items[0].dateStart = "2027-01-01"; },
    (value) => { value.items[1].reviewedAt = "2026-12-20"; },
    (value) => { value.items[1].reviewedAt = "2026-09-01"; },
    (value) => { delete value.items[0].materials; },
    (value) => { value.items[0].primaryUrl = "https://example.com/private"; },
    (value) => { value.items[1].primaryUrl = "javascript:alert(1)"; },
    (value) => { value.groups.push(groups.groups[0]); },
    (value) => { value.entities.find(({ id }) => id === "entity:wk-0001").slug = "replacement"; },
    (value) => { value.metricObservations.push({ value: 100 }); },
  ]) {
    const value = structuredClone(updates);
    change(value);
    assert.throws(() => applyPortfolioUpdates(curation, groups, value));
  }
});

test("metric additions and replacements require one matching dated source and reviewed display", () => {
  assert.throws(() => buildPublicMetrics([], bundle.items, bundle.entities, {
    ...claims, additions: [{ id: "metric:new", publicationState: "public" }],
  }), /unique dated/);
  assert.throws(() => buildPublicMetrics([], bundle.items, bundle.entities, {
    ...claims, claims: [{ ...claims.claims[0], replacesMetricId: "missing" }],
  }), /unresolved/);
  assert.throws(() => buildPublicMetrics([], bundle.items, bundle.entities, claims), /matched 0 rows/);
});
