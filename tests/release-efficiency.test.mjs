import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { classifyCiChanges } from "../scripts/lib/ci-change-classifier.mjs";
import { changesBetween, gitRead, releaseCoverage, verifyCoverage, versionOnlyChange } from "../scripts/lib/release-coverage.mjs";
import { reusableReceipt, validationIdentity } from "../scripts/lib/validation-receipt.mjs";
import { assertBrowserArtifacts, browserEvidenceArtifacts, selectReleaseEvidence, runnerMinutes } from "../scripts/lib/release-resume.mjs";
import { DEFAULT_BROWSER_COVERAGE, HOSTED_BROWSER_LANES, releaseBrowserSchedule } from "../scripts/lib/release-browser-schedule.mjs";
import { browserBuildIdentity } from "../scripts/lib/github-browser-evidence.mjs";

const modes = { simulationExperienceMode: "disabled", simulationAiMode: "authored-only", travelAtlasMode: "atlas-v1" };
const input = { baseSha: "a".repeat(40), candidateSha: "b".repeat(40), previousModes: modes, modes };
const plan = (paths, overrides = {}) => releaseCoverage({ ...input, paths, ...overrides });

test("unknown paths cannot disappear inside a familiar UI change", () => {
  assert.equal(classifyCiChanges(["components/SiteHeader.tsx", "future-runtime/new.config"]).lane, "full");
  assert.equal(classifyCiChanges(["components/WorkFilters.tsx", "docs/testing.md"]).lane, "ui");
  assert.deepEqual(plan(["unknown.config"]).scopes, ["critical", "public", "objects", "room", "travel"]);
});

test("release scope expands for dependency, auth, shared runtime and mode changes", () => {
  for (const file of ["package-lock.json", "worker/index.ts", "app/api/studio/foo/route.ts", "vite.config.ts", "app/globals.css", "components/SiteHeader.tsx"]) {
    assert.equal(plan([file]).lane, "full");
    assert.ok(plan([file]).scopes.includes("travel"));
  }
  assert.deepEqual(plan(["docs/testing.md"]).scopes, ["critical"]);
  for (const file of [".github/runner/README.md", "content/copy/README.md", "releases/README.md"]) {
    assert.equal(classifyCiChanges([file]).lane, "docs");
    assert.deepEqual(plan([file]).scopes, ["critical"]);
  }
  assert.deepEqual(plan(["content/copy/pages/home.md"]).scopes, ["critical", "public"]);
  assert.deepEqual(plan(["components/play/room-3d/RoomStage.tsx"]).scopes, ["critical", "objects", "room"]);
  assert.deepEqual(plan(["lib/server/travel/media.ts"]).scopes, ["critical", "travel"]);
  assert.ok(!plan(["components/simulation/SimulationCampaign.tsx"]).scopes.includes("simulation"));
  assert.ok(plan([], { modes: { ...modes, simulationExperienceMode: "campaign-v1" } }).scopes.includes("simulation"));
  assert.throws(() => plan([], { modes: {} }), /feature modes/);
});

test("version-only exemption compares complete parsed package and lockfile contents", () => {
  for (const name of ["package.json", "package-lock.json"]) {
    const before = { version: "2.6.0", dependencies: { react: "19.2.9" }, packages: { "": { version: "2.6.0" }, "node_modules/react": { version: "19.2.9" } } };
    const after = structuredClone(before);
    after.version = "2.6.1";
    if (name === "package-lock.json") after.packages[""].version = "2.6.1";
    assert.equal(versionOnlyChange(name, JSON.stringify(before), JSON.stringify(after)), true);
    after.packages["node_modules/react"].version = "19.3.0";
    assert.equal(versionOnlyChange(name, JSON.stringify(before), JSON.stringify(after)), false);
  }
  const metadataOnlyPaths = ["package.json", "package-lock.json"];
  assert.equal(plan(metadataOnlyPaths, { metadataOnlyPaths }).lane, "metadata");
  assert.deepEqual(plan(metadataOnlyPaths, { metadataOnlyPaths }).scopes, ["critical"]);
  assert.throws(() => classifyCiChanges(["worker/index.ts"], { metadataOnlyPaths: ["worker/index.ts"] }), /Only verified package/);
});

test("coverage fingerprint rejects changed scope and preserves exact baseline", () => {
  const value = plan(["content/copy/pages/home.md"]);
  assert.equal(verifyCoverage(value), value);
  assert.throws(() => verifyCoverage({ ...value, scopes: ["critical"] }), /incomplete/);
  assert.throws(() => verifyCoverage({ ...value, baseSha: "c".repeat(40) }), /changed/);
});

async function fixture() {
  const root = await mkdtemp(path.join(tmpdir(), "anish-efficiency-"));
  gitRead(root, ["init", "-q"]);
  gitRead(root, ["config", "user.name", "Fixture"]);
  gitRead(root, ["config", "user.email", "fixture@example.test"]);
  gitRead(root, ["config", "commit.gpgsign", "false"]);
  for (const dir of ["components", "tests", "dist/client", "dist/server"]) await mkdir(path.join(root, dir), { recursive: true });
  await writeFile(path.join(root, "components/Original.tsx"), "original");
  await writeFile(path.join(root, "tests/example.mjs"), "test-v1");
  await writeFile(path.join(root, "dist/client/index.js"), "client-v1");
  await writeFile(path.join(root, "dist/server/wrangler.json"), '{"mode":"preview"}');
  gitRead(root, ["add", "components", "tests"]);
  gitRead(root, ["commit", "-qm", "base"]);
  return root;
}

test("coverage includes earlier unreleased commits, not just the final repair", async () => {
  const root = await fixture();
  try {
    const baseSha = gitRead(root, ["rev-parse", "HEAD"]).trim();
    await mkdir(path.join(root, "components/play/room-3d"), { recursive: true });
    await writeFile(path.join(root, "components/play/room-3d/Room.tsx"), "room-v2");
    gitRead(root, ["add", "."]); gitRead(root, ["commit", "-qm", "feature"]);
    await mkdir(path.join(root, "docs"));
    await writeFile(path.join(root, "docs/testing.md"), "repair notes");
    gitRead(root, ["add", "docs"]); gitRead(root, ["commit", "-qm", "last repair"]);
    const candidateSha = gitRead(root, ["rev-parse", "HEAD"]).trim();
    const change = changesBetween(root, baseSha, candidateSha);
    assert.ok(change.paths.includes("components/play/room-3d/Room.tsx"));
    assert.ok(change.paths.includes("docs/testing.md"));
    assert.throws(() => changesBetween(root, candidateSha, baseSha), /Cannot inspect/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("receipts bind SHA, bytes, configuration, suite, runtime and selected inputs", async () => {
  const root = await fixture();
  try {
    const identity = await validationIdentity(root, "rendered", { scopes: ["public"] });
    const receipt = { status: "passed", durationMs: 12, identity };
    assert.equal(reusableReceipt(receipt, identity), true);
    assert.equal(reusableReceipt({ ...receipt, status: "failed" }, identity), false);
    for (const key of Object.keys(identity)) {
      assert.equal(reusableReceipt(receipt, { ...identity, [key]: "changed" }), false, key);
    }
    await writeFile(path.join(root, "dist/server/wrangler.json"), '{"mode":"production"}');
    const config = await validationIdentity(root, "rendered", { scopes: ["public"] });
    assert.notEqual(config.configurationSha256, identity.configurationSha256);
    assert.equal(reusableReceipt(receipt, config), false);
    await writeFile(path.join(root, "tests/example.mjs"), "test-v2");
    assert.notEqual((await validationIdentity(root, "rendered")).suiteSha256, identity.suiteSha256);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("resume does not reuse an older passing run after a newer failure", () => {
  const row = { head_sha: input.candidateSha, name: "Validate", path: ".github/workflows/ci.yml", event: "push", status: "completed", conclusion: "success", id: 1 };
  assert.equal(selectReleaseEvidence([row], input.candidateSha)[0].status, "passed");
  assert.equal(selectReleaseEvidence([row, { ...row, id: 2, conclusion: "failure" }], input.candidateSha)[0].status, "failed");
  assert.equal(selectReleaseEvidence([{ ...row, head_sha: input.baseSha }], input.candidateSha)[0].status, "missing");
  assert.equal(selectReleaseEvidence([{ ...row, path: "lookalike.yml" }], input.candidateSha)[0].status, "missing");
  const browser = { ...row, name: "Browser Quality", path: ".github/workflows/browser-quality.yml" };
  assert.equal(selectReleaseEvidence([browser], input.candidateSha).at(-1).status, "missing");
  assert.equal(selectReleaseEvidence([{ ...browser, event: "workflow_dispatch", run_attempt: 2 }], input.candidateSha).at(-1).runAttempt, 2);
  assert.equal(runnerMinutes([{ started_at: "2026-11-15T10:00:00Z", completed_at: "2026-11-15T10:02:30Z" }, { started_at: null }]), 2.5);
});

test("hosted browser lanes preserve the complete plan and run supplemental phases once", () => {
  const coverages = [DEFAULT_BROWSER_COVERAGE, plan(["docs/testing.md"]), plan(["content/copy/pages/home.md"]),
    plan(["components/play/room-3d/RoomStage.tsx"]), plan(["lib/server/travel/media.ts"]),
    plan([], { modes: { ...modes, simulationExperienceMode: "campaign-v1", travelAtlasMode: "disabled" } })];
  for (const coverage of coverages) {
    const complete = releaseBrowserSchedule(coverage);
    const schedules = HOSTED_BROWSER_LANES.map((lane) => releaseBrowserSchedule(coverage, lane));
    const chromium = schedules.map(([phase]) => phase);
    const files = (phase) => phase.arguments_.slice(0, -3);
    const shards = schedules.flat().filter((phase) => phase.id.startsWith("chromium-room-"));
    assert.equal(shards.length, coverage.scopes.includes("room") ? 2 : 0);
    const split = chromium.flatMap(files);
    if (shards.length) split.push("tests/browser/room-quality.spec.mjs");
    assert.deepEqual(split, files(complete[0]));
    assert.equal(split.length, new Set(split).size);
    for (const phase of chromium) {
      assert.deepEqual(phase.arguments_.slice(-3), complete[0].arguments_.slice(-3));
      assert.equal(phase.timeoutMs, complete[0].timeoutMs);
    }
    assert.equal(chromium.reduce((sum, phase) => sum + phase.workers, 0), 2);
    for (const [index, shard] of shards.entries()) {
      assert.equal(schedules[index][1], shard);
      assert.equal(shard.workers, 1);
      assert.equal(shard.timeoutMs, complete[0].timeoutMs);
      assert.deepEqual(shard.arguments_, [
        "tests/browser/room-quality.spec.mjs", ...complete[0].arguments_.slice(-3), `--shard=${index + 1}/2`,
      ]);
    }
    const extra = schedules.flat().filter((phase) => !phase.id.startsWith("chromium-"));
    assert.deepEqual(extra.map((phase) => phase.id).sort(), complete.slice(1).map((phase) => phase.id).sort());
    assert.equal(new Set(extra.map((phase) => phase.id)).size, extra.length);
  }
});

test("hosted Chromium phases select the complete Playwright release suite exactly once", () => {
  const list = (lane) => releaseBrowserSchedule(DEFAULT_BROWSER_COVERAGE, lane)
    .filter((phase) => phase.id.startsWith("chromium-"))
    .flatMap((phase) => {
      const output = execFileSync(process.execPath, [
        "node_modules/@playwright/test/cli.js", "test", ...phase.arguments_,
        `--workers=${phase.workers}`, "--list", "--reporter=list",
      ], { encoding: "utf8" });
      const cases = output.split("\n").map((line) => line.trim()).filter((line) => line.includes(" › "));
      assert.ok(cases.length, phase.id);
      return cases;
    });
  const complete = list("complete");
  const hosted = HOSTED_BROWSER_LANES.flatMap(list);
  assert.equal(new Set(hosted).size, hosted.length);
  assert.deepEqual(hosted.sort(), complete.sort());
});

const expected = {
  sha: input.candidateSha, artifactSha256: "d".repeat(64), configurationSha256: "e".repeat(64),
  baseSha: input.baseSha, validateRunId: 1234, modes,
};
function browserReport(lane, coverage = plan(["worker/index.ts"])) {
  return {
    schemaVersion: 1, lane, validateRunId: String(expected.validateRunId), status: "passed", coverage,
    identity: {
      schemaVersion: 1, suite: "browser", sourceSha: expected.sha, artifactSha256: expected.artifactSha256,
      configurationSha256: expected.configurationSha256, suiteSha256: "f".repeat(64), inputsSha256: "c".repeat(64),
      node: "v24.18.0", platform: "linux", architecture: "arm64",
    },
    phases: releaseBrowserSchedule(coverage, lane).map(({ id }) => ({ id, status: "passed", durationMs: 10 })),
  };
}

test("release preparation binds Browser Quality to the producing Validate artifact and deployed baseline", () => {
  const reports = HOSTED_BROWSER_LANES.map((lane) => browserReport(lane));
  assert.doesNotThrow(() => assertBrowserArtifacts(reports, expected));
  assert.doesNotThrow(() => assertBrowserArtifacts([browserReport("complete")], expected));
  assert.doesNotThrow(() => assertBrowserArtifacts([browserReport("complete", DEFAULT_BROWSER_COVERAGE)], expected));
  assert.throws(() => assertBrowserArtifacts(reports, { ...expected, artifactSha256: "a".repeat(64) }), /validated build/);
  assert.throws(() => assertBrowserArtifacts(reports, { ...expected, configurationSha256: "a".repeat(64) }), /configuration/);
  assert.throws(() => assertBrowserArtifacts(reports, { ...expected, validateRunId: 9999 }), /validated build/);
  assert.throws(() => assertBrowserArtifacts(reports, { ...expected, baseSha: "c".repeat(40) }), /baseline/);
  assert.throws(() => assertBrowserArtifacts(reports, { ...expected, modes: { ...modes, travelAtlasMode: "disabled" } }), /feature modes/);
});

test("a missing, skipped, or mismatched browser phase or lane never counts as release evidence", () => {
  const pages = browserReport("pages");
  const interaction = browserReport("interaction");
  assert.throws(() => assertBrowserArtifacts([pages], expected), /both hosted lanes/);
  assert.throws(() => assertBrowserArtifacts([pages, pages], expected), /both hosted lanes/);
  assert.throws(() => assertBrowserArtifacts([pages, browserReport("complete")], expected), /both hosted lanes/);
  for (const lane of [pages, interaction]) {
    const missing = { ...lane, phases: lane.phases.filter((phase) => !phase.id.startsWith("chromium-room-")) };
    assert.throws(() => assertBrowserArtifacts([missing, lane === pages ? interaction : pages], expected), /passing phases/);
  }
  const duplicate = { ...interaction, phases: [interaction.phases[0], pages.phases[1]] };
  assert.throws(() => assertBrowserArtifacts([pages, duplicate], expected), /passing phases/);
  for (const partial of [
    { ...pages, phases: pages.phases.slice(0, -1) },
    { ...pages, phases: pages.phases.map((phase) => phase.id === "webkit" ? { ...phase, status: "skipped" } : phase) },
    { ...pages, phases: pages.phases.map((phase) => phase.id === "lighthouse" ? { ...phase, durationMs: -1 } : phase) },
  ]) assert.throws(() => assertBrowserArtifacts([partial, interaction], expected), /passing phases/);
  assert.throws(() => assertBrowserArtifacts([{ ...pages, status: "failed" }, interaction], expected), /validated build/);
  assert.throws(() => assertBrowserArtifacts([pages, { ...interaction, identity: { ...interaction.identity, suiteSha256: "a".repeat(64) } }], expected), /validated build/);
  assert.throws(() => assertBrowserArtifacts([pages, browserReport("interaction", plan(["docs/testing.md"]))], expected), /coverage/);
});

test("browser artifact discovery rejects expired, legacy, and incomplete evidence", () => {
  const artifact = (lane, expired = false) => ({ name: `browser-evidence-${expected.sha}-${lane}`, expired });
  assert.deepEqual(browserEvidenceArtifacts([artifact("interaction"), artifact("pages")], expected.sha).map(({ lane }) => lane), HOSTED_BROWSER_LANES);
  assert.deepEqual(browserEvidenceArtifacts([artifact("complete")], expected.sha).map(({ lane }) => lane), ["complete"]);
  for (const entries of [[artifact("pages"), artifact("interaction", true)], [artifact("complete"), artifact("pages")], [{ name: `browser-evidence-${expected.sha}`, expired: false }]]) {
    assert.throws(() => browserEvidenceArtifacts(entries, expected.sha), /both hosted lanes/);
  }
});

test("the direct release planner excludes only the generated production config from the validated byte set", () => {
  const file = (name) => ({ path: name, bytes: 10, sha256: "d".repeat(64) });
  const artifacts = [file("dist/client/index.js"), file("dist/server/wrangler.json")];
  const raw = browserBuildIdentity({ artifacts });
  assert.deepEqual(browserBuildIdentity({ artifacts: [...artifacts, file("dist/server/wrangler.public.json")] }, { prepared: true }), raw);
  assert.notDeepEqual(browserBuildIdentity({ artifacts: [...artifacts, file("dist/server/wrangler.other.json")] }, { prepared: true }), raw);
  assert.notDeepEqual(browserBuildIdentity({ artifacts: [{ ...artifacts[0], bytes: 11 }, artifacts[1]] }, { prepared: true }), raw);
});
