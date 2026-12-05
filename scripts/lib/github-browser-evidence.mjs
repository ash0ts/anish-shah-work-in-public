import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { deployableArtifactSetSha256 } from "./deployable-artifact-contract.mjs";
import { digest } from "./release-coverage.mjs";
import { assertBrowserArtifacts, browserEvidenceArtifacts } from "./release-resume.mjs";

export function githubEvidence(...args) {
  const result = spawnSync("gh", args, { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error("GitHub evidence could not be read. No release action was taken.");
  return result.stdout;
}

export function browserBuildIdentity(manifest, { prepared = false } = {}) {
  // Candidate preparation adds only the reviewed production configuration.
  // Compare the validated bytes excluding that one file, not arbitrary configs.
  const artifacts = prepared
    ? manifest.artifacts.filter((artifact) => artifact.path !== "dist/server/wrangler.public.json")
    : manifest.artifacts;
  return {
    artifactSha256: deployableArtifactSetSha256(artifacts),
    configurationSha256: digest(artifacts.filter(({ path: name }) => /wrangler.*\.json$/.test(name))),
  };
}

export async function verifyGithubBrowserEvidence({ repository, browserRunId, sha, ...expected }) {
  const { artifacts } = JSON.parse(githubEvidence("api", `repos/${repository}/actions/runs/${browserRunId}/artifacts?per_page=100`));
  const lanes = browserEvidenceArtifacts(artifacts, sha);
  const directory = await mkdtemp(path.join(tmpdir(), "anish-browser-evidence-"));
  try {
    const reports = [];
    for (const { lane, name } of lanes) {
      const destination = path.join(directory, lane);
      githubEvidence("run", "download", String(browserRunId), "--repo", repository, "--name", name, "--dir", destination);
      reports.push(JSON.parse(await readFile(path.join(destination, "browser-quality-timing.json"), "utf8")));
    }
    assertBrowserArtifacts(reports, { sha, ...expected });
    return reports;
  } finally {
    await rm(directory, { recursive: true });
  }
}
