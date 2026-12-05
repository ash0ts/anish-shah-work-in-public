import { isDeepStrictEqual } from "node:util";
import { REQUIRED_VALIDATION_RUNS } from "./release-contract.mjs";
import { assertModes, verifyCoverage } from "./release-coverage.mjs";
import { DEFAULT_BROWSER_COVERAGE, HOSTED_BROWSER_LANES, releaseBrowserSchedule } from "./release-browser-schedule.mjs";

const sha256 = /^[a-f0-9]{64}$/u;
const runId = /^[1-9][0-9]{0,19}$/u;

function requiredLanes(lanes) {
  if (lanes.length === 1 && lanes[0] === "complete") return lanes;
  if (lanes.length === HOSTED_BROWSER_LANES.length && HOSTED_BROWSER_LANES.every((lane) => lanes.includes(lane))) {
    return HOSTED_BROWSER_LANES;
  }
  throw new Error("Browser Quality must include both hosted lanes or one complete owner-runner lane.");
}

export function browserEvidenceArtifacts(artifacts, sha) {
  if (!/^[a-f0-9]{40}$/u.test(sha)) throw new Error("Browser evidence requires an exact release SHA.");
  const prefix = `browser-evidence-${sha}-`;
  const current = artifacts.filter(({ name, expired }) => name.startsWith(prefix) && expired === false);
  return requiredLanes(current.map(({ name }) => name.slice(prefix.length)))
    .map((lane) => ({ lane, name: prefix + lane }));
}

export function assertBrowserArtifacts(reports, { sha, artifactSha256, configurationSha256, validateRunId, baseSha, modes }) {
  assertModes(modes);
  requiredLanes(reports.map((report) => report?.lane));
  const { coverage, identity } = reports[0];
  if (!/^[a-f0-9]{40}$/u.test(sha) || !sha256.test(artifactSha256) || !sha256.test(configurationSha256) || !runId.test(String(validateRunId)) ||
      identity?.schemaVersion !== 1 || identity.suite !== "browser" || identity.sourceSha !== sha ||
      identity.artifactSha256 !== artifactSha256 || identity.configurationSha256 !== configurationSha256 ||
      !sha256.test(identity.suiteSha256) || !sha256.test(identity.inputsSha256) ||
      identity.platform !== "linux" || identity.architecture !== "arm64" || !/^v\d+\.\d+\.\d+$/u.test(identity.node)) {
    throw new Error("Browser evidence does not match the validated build and configuration.");
  }
  if (coverage?.mode === "conservative-full") {
    if (!isDeepStrictEqual(coverage, DEFAULT_BROWSER_COVERAGE)) throw new Error("Incomplete conservative browser coverage.");
    if (modes.simulationExperienceMode !== "disabled" || modes.simulationAiMode !== "authored-only" || modes.travelAtlasMode !== "atlas-v1") throw new Error("Non-default feature modes require explicit browser coverage.");
  } else {
    verifyCoverage(coverage);
    if (!baseSha || coverage.baseSha !== baseSha || coverage.candidateSha !== sha) throw new Error("Browser evidence uses a different deployed baseline.");
    if (!isDeepStrictEqual(coverage.modes, modes)) throw new Error("Browser evidence uses different feature modes.");
  }
  for (const report of reports) {
    if (report.schemaVersion !== 1 || report.status !== "passed" || report.validateRunId !== String(validateRunId) ||
        !isDeepStrictEqual(report.identity, identity) || !isDeepStrictEqual(report.coverage, coverage)) {
      throw new Error("Browser evidence does not match the validated build and coverage.");
    }
    const expected = releaseBrowserSchedule(coverage, report.lane);
    if (!Array.isArray(report.phases) || report.phases.length !== expected.length ||
        expected.some(({ id }, index) => {
          const phase = report.phases[index];
          return phase?.id !== id || phase.status !== "passed" || !Number.isFinite(phase.durationMs) || phase.durationMs < 0;
        })) {
      throw new Error(`Browser Quality lane "${report.lane}" is missing passing phases.`);
    }
  }
}

export function selectReleaseEvidence(runs, sha) {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error("Release SHA must be exact.");
  return REQUIRED_VALIDATION_RUNS.map(({ kind, name, workflowPath }) => {
    const run = runs.filter((entry) => entry.head_sha === sha && entry.name === name && entry.path === workflowPath &&
      (entry.event === "workflow_dispatch" || (kind !== "browser" && entry.event === "push")))
      .sort((a, b) => Number(b.id) - Number(a.id))[0];
    return { kind, name, runId: run?.id ?? null, runAttempt: run?.run_attempt ?? null, url: run?.html_url ?? null,
      status: !run ? "missing" : run.status !== "completed" ? "running" : run.conclusion === "success" ? "passed" : "failed" };
  });
}

export function runnerMinutes(jobs) {
  return jobs.reduce((total, job) => {
    const start = Date.parse(job.started_at), end = Date.parse(job.completed_at);
    return total + (Number.isFinite(start) && Number.isFinite(end) && end >= start ? (end - start) / 60_000 : 0);
  }, 0);
}
