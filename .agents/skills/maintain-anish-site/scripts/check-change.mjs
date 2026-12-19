#!/usr/bin/env node

import { createHash } from "node:crypto";
import { reviewedExports } from "./reabd-exports.mjs";
import { spawnSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import path from "node:path";
import { classifyCiChanges } from "../../../../scripts/lib/ci-change-classifier.mjs";
import { verifyAttestedArtifacts } from "./content-attestation-policy.mjs";
import { scanSensitiveContent } from "./sensitive-content.mjs";

const HELP = `Usage: node check-change.mjs [--plan | --run | --full] [--base <git-ref>] [--path <repo-relative-path>]...

  --plan   Print guardrails and selected checks (default).
  --run    Run checks selected from changed paths.
  --full   Run the complete repository validation gate.
  --base   Include committed changes from the merge-base with this ref through HEAD.
  --path   Print a fixture plan without reading changed paths from Git. Plan only.
`;

function fail(message) {
  console.error(message);
  process.exit(2);
}

let mode = "plan";
let explicitMode = false;
const fixturePaths = [];
let baseRef = null;
const argumentsList = process.argv.slice(2);
for (let index = 0; index < argumentsList.length; index += 1) {
  const argument = argumentsList[index];
  if (argument === "--help" || argument === "-h") {
    console.log(HELP);
    process.exit(0);
  }
  if (["--plan", "--run", "--full"].includes(argument)) {
    if (explicitMode) fail("Choose only one of --plan, --run, or --full.");
    explicitMode = true;
    mode = argument.slice(2);
    continue;
  }
  if (argument === "--path") {
    const value = argumentsList[index + 1];
    if (!value || value.startsWith("--")) fail("--path requires a value.");
    fixturePaths.push(value);
    index += 1;
    continue;
  }
  if (argument === "--base") {
    const value = argumentsList[index + 1];
    if (!value || value.startsWith("--")) fail("--base requires a Git ref.");
    if (baseRef !== null) fail("Provide --base only once.");
    if (/^[\s-]|[\u0000-\u001f\u007f]/u.test(value)) {
      fail("--base must be a safe Git ref, not an option or control string.");
    }
    baseRef = value;
    index += 1;
    continue;
  }
  fail(`Unknown argument: ${argument}`);
}

function runGit(args, { allowFailure = false } = {}) {
  const result = spawnSync("git", args, {
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
  });
  if (result.status !== 0 && !allowFailure) {
    fail(result.stderr.trim() || `git ${args.join(" ")} failed.`);
  }
  return result;
}

const root = runGit(["rev-parse", "--show-toplevel"]).stdout.trim();
if (!root) fail("Run this helper inside the anish-site Git repository.");
if (baseRef !== null && fixturePaths.length > 0) {
  fail("Use either --base or --path fixtures, not both.");
}
if (mode !== "plan" && fixturePaths.length > 0) {
  fail("--path is for fixture plans only; run checks against the actual Git diff.");
}

const baseCommit =
  baseRef === null
    ? null
    : runGit([
        "rev-parse",
        "--verify",
        "--end-of-options",
        `${baseRef}^{commit}`,
      ]).stdout.trim();
const mergeBase = baseCommit
  ? runGit(["merge-base", baseCommit, "HEAD"]).stdout.trim()
  : null;

function normalizeRelativePath(value) {
  const normalized = path.posix.normalize(value.replaceAll("\\", "/"));
  if (
    !normalized ||
    normalized === "." ||
    path.posix.isAbsolute(normalized) ||
    normalized === ".." ||
    normalized.startsWith("../")
  ) {
    fail(`Path must stay inside the repository: ${value}`);
  }
  return normalized.replace(/^\.\//, "");
}

function lines(result) {
  return result.stdout
    .split("\n")
    .map((value) => value.trim())
    .filter(Boolean);
}

function changedPaths() {
  if (fixturePaths.length) return fixturePaths.map(normalizeRelativePath);
  const values = [
    ...(baseCommit
      ? lines(
          runGit([
            "diff",
            "--name-only",
            "--diff-filter=ACMRD",
            `${baseCommit}...HEAD`,
          ]),
        )
      : []),
    ...lines(runGit(["diff", "--name-only", "--diff-filter=ACMRD"])),
    ...lines(runGit(["diff", "--cached", "--name-only", "--diff-filter=ACMRD"])),
    ...lines(runGit(["ls-files", "--others", "--exclude-standard"])),
  ];
  return values.map(normalizeRelativePath);
}

function deletedPaths() {
  if (fixturePaths.length) return new Set();
  return new Set(
    [
      ...(baseCommit
        ? lines(
            runGit([
              "diff",
              "--name-only",
              "--diff-filter=D",
              `${baseCommit}...HEAD`,
            ]),
          )
        : []),
      ...lines(runGit(["diff", "--name-only", "--diff-filter=D"])),
      ...lines(runGit(["diff", "--cached", "--name-only", "--diff-filter=D"])),
    ].map(normalizeRelativePath),
  );
}

const paths = [...new Set(changedPaths())].sort();
const deleted = deletedPaths();
const trackedPaths = lines(runGit(["ls-files"])).map(normalizeRelativePath);
const violations = [];
const warnings = [];
const notes = [];

function matchesAny(value, patterns) {
  return patterns.some((pattern) => pattern.test(value));
}

function existsInHead(value) {
  return (
    runGit(["cat-file", "-e", `HEAD:${value}`], { allowFailure: true }).status ===
    0
  );
}

function existedBeforeChange(value) {
  if (baseCommit === null) return existsInHead(value);
  return (
    runGit(["cat-file", "-e", `${baseCommit}:${value}`], {
      allowFailure: true,
    }).status === 0
  );
}

function isSensitivePath(value) {
  const base = path.posix.basename(value);
  if (value === "content/private/.gitignore") return false;
  return (
    (base === ".env" || (base.startsWith(".env.") && base !== ".env.example")) ||
    value === ".wrangler" ||
    value.startsWith(".wrangler/") ||
    value === "content/private" ||
    value.startsWith("content/private/") ||
    /(?:^|\/)anish-content\.v1\.json$/i.test(value) ||
    /(?:^|\/)anish_shah_(?:impact|public_footprint)[^/]*\.(?:csv|md)$/i.test(value) ||
    value === "dist/server/wrangler.public.json" ||
    /^(?:credentials?|secrets?)(?:\.[^.]+)?$/i.test(base) ||
    /\.(?:pem|key|p12|pfx)$/i.test(base)
  );
}

function scanTarget(value) {
  const absolutePath = path.join(root, value);
  let stats;
  try {
    stats = lstatSync(absolutePath);
  } catch {
    return;
  }
  if (stats.isSymbolicLink()) {
    violations.push(`${value}: symbolic links cannot be safely content-scanned.`);
    return;
  }
  if (!stats.isFile()) return;
  // Binary cuts are bound to the bytes scanned in the Reabd content test.
  // Check even a truncated replacement below the normal text scan limit.
  const film = reviewedExports.get(value);
  if (film) {
    if (stats.size !== film.bytes || stats.size >= 25 * 1024 * 1024 ||
        createHash("sha256").update(readFileSync(absolutePath)).digest("hex") !== film.sha256) {
      violations.push(`${value}: file does not match the reviewed Reabd export.`);
    }
    return;
  }
  if (stats.size > 8 * 1024 * 1024) {
    violations.push(`${value}: tracked or changed file exceeds the 8 MiB content-scan limit.`);
    return;
  }
  const content = readFileSync(absolutePath, "utf8");
  for (const finding of scanSensitiveContent(value, content)) {
    violations.push(`${value}: ${finding}.`);
  }
}

for (const value of trackedPaths) {
  if (isSensitivePath(value) && !deleted.has(value)) {
    violations.push(`${value}: sensitive or private material is tracked by Git.`);
  }
}

for (const value of paths) {
  if (isSensitivePath(value) && !deleted.has(value)) {
    violations.push(`${value}: sensitive or machine-local path must not be changed or staged.`);
  }
  if (
    (/^drizzle\/\d+_[^/]+\.sql$/.test(value) ||
      /^drizzle\/meta\/\d+_snapshot\.json$/.test(value)) &&
    existedBeforeChange(value)
  ) {
    violations.push(`${value}: applied migrations are immutable; add the next migration instead.`);
  }
}

for (const value of new Set([...trackedPaths, ...paths])) scanTarget(value);

const generatedContentChanged = paths.some((value) =>
  matchesAny(value, [
    /^content\/public\//,
    /^content\/schema\//,
    /^content\/reports\/migration-quality\.md$/,
  ]),
);
const contentInputChanged = paths.some((value) =>
  matchesAny(value, [
    /^content\/curation\//,
    /^content\/presentation\//,
    /^scripts\/build-content\.mjs$/,
    /^scripts\/content\//,
  ]),
);
const contentAttestationChanged = paths.includes(
  "content/public/anish-content.public.v1.attestation.json",
);
if (generatedContentChanged && !contentInputChanged) {
  warnings.push("Generated content changed without a curation, presentation, or importer change; do not hand-edit generated output.");
}
if (generatedContentChanged && !contentAttestationChanged) {
  violations.push("Generated public content changed without a matching checked-in content attestation update.");
}
if (generatedContentChanged && contentAttestationChanged) {
  const attestationPath = path.join(
    root,
    "content/public/anish-content.public.v1.attestation.json",
  );
  try {
    const attestationText = readFileSync(attestationPath, "utf8");
    const attestedArtifacts = new Map();
    for (const artifactPath of [
      "content/public/anish-content.public.v1.json",
      "content/schema/anish-content.schema.json",
      "types/content.ts",
    ]) {
      if (!paths.includes(artifactPath)) continue;
      attestedArtifacts.set(
        artifactPath,
        readFileSync(path.join(root, artifactPath), "utf8"),
      );
    }
    for (const violation of verifyAttestedArtifacts(
      attestationText,
      attestedArtifacts,
    )) {
      violations.push(violation);
    }
  } catch {
    violations.push("Generated content changed but its attestation or an attested artifact is unreadable.");
  }
}

const ownerRouteChanged = paths.some((value) =>
  /^app\/api\/studio\/.*\/route\.ts$/.test(value),
);
const authOrOAuthChanged = paths.some((value) =>
  matchesAny(value, [
    /^worker\/(?:access|index)\.ts$/,
    /^lib\/server\/(?:cloudflare-access|owner-auth|owner-policy|request-security)/,
    /^lib\/server\/(?:http|connectors)\/.*oauth/i,
    /^app\/api\/(?:studio\/connectors\/[^/]+\/oauth|connectors\/[^/]+\/oauth)\//,
  ]),
);
const securityTestChanged = paths.some(
  (value) =>
    !deleted.has(value) &&
    /^tests\/(?:backend|security|cloudflare|travel-(?:backend|security)|content-.*(?:connector|oauth|strava)|play-promotion)/.test(value),
);
const securityTestsDeleted = paths.filter(
  (value) =>
    deleted.has(value) &&
    /^tests\/(?:backend|security|cloudflare|travel-(?:backend|security)|content-.*(?:connector|oauth|strava)|play-promotion)/.test(value),
);
if (securityTestsDeleted.length > 0 && !securityTestChanged) {
  violations.push(
    `Security regression coverage was deleted without replacement: ${securityTestsDeleted.join(", ")}.`,
  );
}
if ((ownerRouteChanged || authOrOAuthChanged) && !securityTestChanged) {
  violations.push("Owner write/auth/OAuth code changed without a security or connector regression test in the same change.");
}

const checks = [];
const domains = new Set();
function addCheck(command) {
  if (!checks.includes(command)) checks.push(command);
}

const contentPaths = [
  /^content\/(?:curation|presentation|public|schema|reports)\//,
  /^scripts\/build-content\.mjs$/,
  /^scripts\/content\//,
  /^lib\/(?:content|content-selectors|server\/public-content)/,
  /^types\/content/,
];
const contentChanged = paths.some((value) => matchesAny(value, contentPaths));
const copyPaths = [
  /^content\/copy\/(?!README\.md$)/,
  /^lib\/(?:copy|copy-contract|copy-ownership|copy-voice-contract)\.ts$/,
  /^lib\/server\/(?:copy-ownership|root-metadata)\.ts$/,
  /^scripts\/(?:generate-copy-deck|copy-deck-diff|copy-only-lane|copy-voice-check|check-public-language-ownership|capture-copy-preview)\.mjs$/,
  /^scripts\/lib\/(?:copy-deck|copy-only-lane|copy-voice|public-language-ownership)\.mjs$/,
  /^tests\/(?:copy-(?:deck|only-lane|voice)|public-language-ownership)\.test\.mjs$/,
  /^types\/copy\.ts$/,
];
const copyChanged = paths.some((value) => matchesAny(value, copyPaths));
const docsChanged = paths.some((value) =>
  matchesAny(value, [
    /^README\.md$/,
    /^CONTRIBUTING\.md$/,
    /^SECURITY\.md$/,
    /^docs\//,
    /^content\/README\.md$/,
    /^content\/copy\/README\.md$/,
    /^releases\/README\.md$/,
    /^\.github\/(?:runner\/README\.md|pull_request_template\.md|PULL_REQUEST_TEMPLATE\/copy-change\.md)$/,
    /^\.agents\/skills\/.*\.md$/,
  ]),
);
const localDxChanged = paths.some((value) =>
  matchesAny(value, [
    /^\.env\.example$/,
    /^scripts\/(?:setup-local|doctor)\.mjs$/,
    /^scripts\/lib\/local-dx\.mjs$/,
    /^tests\/local-dx\.test\.mjs$/,
  ]),
);
const docsToolingChanged = paths.some((value) =>
  matchesAny(value, [
    /^scripts\/check-docs\.mjs$/,
    /^scripts\/lib\/docs-check\.mjs$/,
    /^tests\/docs-check\.test\.mjs$/,
  ]),
);
const skillToolingChanged = paths.some((value) =>
  matchesAny(value, [
    /^scripts\/validate-repository-skills\.mjs$/,
    /^tests\/repository-skills\.test\.mjs$/,
  ]),
);
const developerExperienceChanged =
  localDxChanged || docsToolingChanged || skillToolingChanged;
const uiChanged = paths.some((value) =>
  matchesAny(value, [
    /^app\/(?!api\/)/,
    /^components\//,
    /^lib\/(?:seo|site-constants)/,
    /\.module\.css$/,
  ]),
);
const connectorChanged = paths.some((value) =>
  matchesAny(value, [
    /^app\/api\/(?:studio\/)?connectors\//,
    /^app\/studio\/(?:ConnectorControls|connectors\/)/,
    /^components\/(?:SpotifyStream|PersonalStreams|spotify\/|play\/(?:CollectionStream|DiscogsStream|MovementStream|StreamChrome|StreamPresentation)(?:\.|\/))/,
    /^lib\/server\/(?:connectors|http\/(?:connector|myanimelist|spotify|discogs)|strava-config|play-promotion)/,
    /^drizzle\//,
  ]),
);
const backendChanged = paths.some((value) =>
  matchesAny(value, [
    /^app\/api\//,
    /^db\/schema\.ts$/,
    /^drizzle\//,
    /^lib\/server\//,
  ]),
);
const migrationChanged = paths.some((value) => /^drizzle\//.test(value));
const travelChanged = paths.some((value) =>
  matchesAny(value, [
    /^app\/(?:api\/studio\/travel|api\/travel(?:-media)?|studio\/travel|play\/travel)\//,
    /^components\/play\/travel\//,
    /^lib\/(?:server\/)?travel\//,
    /^public\/assets\/travel\//,
    /^scripts\/travel\//,
    /^types\/travel\.ts$/,
  ]),
);
const simulationChanged = paths.some((value) =>
  matchesAny(value, [
    /^app\/(?:api\/simulation|api\/studio\/simulation|simulation)\//,
    /^components\/simulation\//,
    /^content\/presentation\/simulation(?:\.|\/)/,
    /^lib\/(?:server\/)?simulation\//,
    /^scripts\/(?:run-local-simulation-live|simulation-)/,
    /^tests\/simulation(?:-|\/)/,
    /^types\/simulation\.ts$/,
  ]),
);
const simulationSensitiveChanged = paths.some((value) =>
  matchesAny(value, [
    /^app\/api\/(?:simulation|studio\/simulation)\//,
    /^lib\/server\/simulation\//,
  ]),
);
const simulationRegressionChanged = paths.some(
  (value) =>
    !deleted.has(value) &&
    /^tests\/simulation-(?:backend|migrations|play-grounding)\.test\.mjs$/.test(
      value,
    ),
);
if (simulationSensitiveChanged && !simulationRegressionChanged) {
  violations.push(
    "Simulation API, session, Gateway, or privacy code changed without a Simulation backend/security regression test in the same change.",
  );
}

const travelMediaSensitiveChanged = paths.some((value) =>
  matchesAny(value, [
    /^app\/api\/(?:studio\/travel\/(?:photos|uploads)|travel-media)\//,
    /^lib\/server\/travel\/(?:repository\/)?(?:media|photos|uploads-media|publication)(?:\.|\/)/,
  ]),
);
const travelRegressionChanged = paths.some(
  (value) =>
    !deleted.has(value) &&
    /^tests\/travel-(?:backend|security)\.test\.mjs$/.test(value),
);
if (travelMediaSensitiveChanged && !travelRegressionChanged) {
  violations.push(
    "Travel upload, media, photo, or publication code changed without a Travel backend/security regression test in the same change.",
  );
}

const roomRegistryChanged = paths.some((value) =>
  matchesAny(value, [
    /^app\/play\/\[objectSlug\]\//,
    /^components\/play\/room-platform\/(?:room-object-contract|room-registry|room-types)\.ts$/,
  ]),
);
const roomRegistryRegressionChanged = paths.some(
  (value) => !deleted.has(value) && value === "tests/play-room-routes.test.mjs",
);
if (roomRegistryChanged && !roomRegistryRegressionChanged) {
  violations.push(
    "The closed room registry or direct-route dispatch changed without a registry-parity regression test in the same change.",
  );
}
const securityOrReleaseChanged = paths.some((value) =>
  matchesAny(value, [
    /^worker\//,
    /^lib\/server\/(?:cloudflare-access|owner-auth|owner-policy|request-security|credential-crypto|editorial-policy|runtime-env|csp)/,
    /^scripts\/(?:check-codeql-sarif|check-dependency-audit|prepare-cloudflare-release|publication-bootstrap-snippet|public-content-attestation|release-command|release-preflight|run-browser-quality|run-lighthouse-quality|scan-release-bundle|write-release-plan|write-release-attestation)\.mjs$/,
    /^scripts\/deployable-artifact-manifest\.mjs$/,
    /^scripts\/lib\/release(?:-[a-z0-9]+)*-contract\.mjs$/,
    /^scripts\/lib\/deployable-artifact-contract\.mjs$/,
    /^releases\/(?!README\.md$)/,
    /^\.github\/(?!runner\/README\.md$|pull_request_template\.md$|PULL_REQUEST_TEMPLATE\/copy-change\.md$)/,
  ]),
);
const dependencyChanged = paths.some((value) =>
  /^(?:package\.json|package-lock\.json|vite\.config\.|tsconfig\.|next\.config\.)/.test(value),
);
const skillChanged =
  skillToolingChanged ||
  paths.some(
    (value) => value === "AGENTS.md" || value.startsWith(".agents/skills/"),
  );
const releaseChanged = paths.some((value) =>
  matchesAny(value, [
    /^releases\/(?!README\.md$)/,
    /^scripts\/(?:check-codeql-sarif|check-dependency-audit|prepare-cloudflare-release|publication-bootstrap-snippet|public-content-attestation|release-command|release-preflight|run-browser-quality|run-lighthouse-quality|scan-release-bundle|write-release-plan|write-release-attestation)\.mjs$/,
    /^scripts\/deployable-artifact-manifest\.mjs$/,
    /^scripts\/lib\/release(?:-[a-z0-9]+)*-contract\.mjs$/,
    /^scripts\/lib\/deployable-artifact-contract\.mjs$/,
  ]),
);

// Use the PR Gate's classifier for runtime risk and browser scopes. Known local
// tooling and content inputs keep their specific checks; they are not unknown
// runtime changes. Keep the actual PR lane visible even when local checks differ.
const ciPlan = paths.length ? classifyCiChanges(paths) : null;
const runtimePaths = paths.filter((value) => !matchesAny(value, [
  /^\.agents\/skills\/maintain-anish-site\/(?:scripts\/check-change\.mjs|tests\/check-change\.test\.mjs)$/,
  /^\.env\.example$/,
  /^scripts\/(?:setup-local|doctor|check-docs|validate-repository-skills)\.mjs$/,
  /^scripts\/lib\/(?:local-dx|docs-check)\.mjs$/,
  /^tests\/(?:local-dx|docs-check|repository-skills)\.test\.mjs$/,
  /^content\/(?:curation|public|schema|reports)\//,
  /^scripts\/content\//,
  /^scripts\/build-content\.mjs$/,
  /^types\/content/,
  ...copyPaths,
]));
const runtimePlan = runtimePaths.length ? classifyCiChanges(runtimePaths) : null;
const fullValidation = mode === "full" || dependencyChanged || releaseChanged ||
  securityOrReleaseChanged || runtimePlan?.areas.includes("full");
const browserScopes = new Set(ciPlan?.browserScopes);
if (travelChanged) browserScopes.add("travel");
if (simulationChanged) browserScopes.add("simulation");
if (copyChanged && ciPlan?.lane !== "copy") browserScopes.add("public");

if (contentChanged) domains.add("canonical-content");
if (copyChanged) domains.add("copy-deck");
if (docsChanged) domains.add("documentation");
if (uiChanged) domains.add("public-ui");
if (connectorChanged) domains.add("connectors");
if (backendChanged) domains.add("backend-storage");
if (migrationChanged) domains.add("migration");
if (travelChanged) domains.add("travel");
if (simulationChanged) domains.add("simulation");
if (securityOrReleaseChanged) domains.add("security-release");
if (dependencyChanged) domains.add("dependencies-build");
if (skillChanged) domains.add("agent-maintenance");
if (developerExperienceChanged) domains.add("developer-experience");

const deletedReleaseGuard = paths.find(
  (value) =>
    deleted.has(value) &&
    matchesAny(value, [
      /^scripts\/(?:check-codeql-sarif|check-dependency-audit|prepare-cloudflare-release|publication-bootstrap-snippet|public-content-attestation|release-command|release-preflight|run-browser-quality|run-lighthouse-quality|scan-release-bundle|write-release-plan|write-release-attestation)\.mjs$/,
      /^scripts\/deployable-artifact-manifest\.mjs$/,
      /^scripts\/lib\/release(?:-[a-z0-9]+)*-contract\.mjs$/,
      /^scripts\/lib\/deployable-artifact-contract\.mjs$/,
    ]),
);
if (deletedReleaseGuard) {
  violations.push(`${deletedReleaseGuard}: release guardrails cannot be deleted without an explicitly reviewed replacement.`);
}

if (contentChanged) {
  addCheck("npm run verify:content");
  addCheck("npm run content:attest");
  addCheck("npm run test:content");
  addCheck("npm run typecheck");
}
if (copyChanged) {
  addCheck("npm run copy:check");
  addCheck("npm run copy:test");
  addCheck(
    mergeBase === null
      ? "npm run copy:diff"
      : `npm run copy:diff -- --base ${mergeBase}`,
  );
  addCheck(
    mergeBase === null
      ? "npm run copy:audit"
      : `npm run copy:audit -- --base ${mergeBase}`,
  );
  addCheck("npm run typecheck");
  if (ciPlan?.lane !== "copy") {
    addCheck("npm run build");
    addCheck("npm run test:rendered");
  } else {
    notes.push("Use the trusted copy preview for affected-route rendering and browser review.");
  }
  notes.push(
    "Review copy:audit against the intended base and owner-check every FACT-CHECK field before merge.",
  );
}
if (docsChanged) {
  addCheck("npm run docs:check");
}
if (localDxChanged) {
  addCheck("npm run test:local-dx");
  addCheck("npm run lint");
}
if (docsToolingChanged) {
  addCheck("npm run docs:check");
  addCheck("npm run test:local-dx");
  addCheck("npm run lint");
}
if (uiChanged) {
  addCheck("npm run typecheck");
  addCheck("npm run lint");
  addCheck("npm run build");
  addCheck("npm run test:rendered");
}
if (connectorChanged) {
  addCheck("npm run typecheck");
  addCheck("npm run test:content");
  addCheck("npm run test:backend");
}
if (backendChanged) {
  addCheck("npm run typecheck");
  addCheck("npm run test:backend");
}
if (migrationChanged) {
  addCheck("npm run db:local:migrate:clean");
}
if (travelChanged) {
  addCheck("npm run travel:geography:check");
  addCheck("npm run test:backend");
  addCheck("npm run test:rendered");
  addCheck("npm run db:local:migrate:clean");
  addCheck("npm run build");
}
if (simulationChanged) {
  addCheck("npm run typecheck");
  addCheck("npm run test:backend");
  addCheck("npm run test:rendered");
  addCheck("npm run build");
  addCheck("npm run bundle:scan");
  notes.push(
    "For Simulation incidents, verify AI Gateway prompt/response logging and caching are disabled before changing hosted configuration; preserve only sanitized incident evidence and follow the owner-authorized deletion/containment runbook.",
  );
}
if (securityOrReleaseChanged) {
  addCheck("npm run typecheck");
  addCheck("npm run test:backend");
  addCheck("npm run build");
  addCheck("npm run bundle:scan");
  addCheck("npm run security:audit");
}
if (skillChanged) {
  notes.push("Validate changed skills with skill-creator's quick_validate.py before handoff.");
  addCheck("npm run test:maintenance-skill");
}
if (releaseChanged) {
  notes.push(
    "This validates release-code changes only. Run validate:release separately only for a clean, pushed, explicitly approved production candidate with exact-SHA workflow evidence.",
  );
  notes.push(
    "The maintenance helper never deploys, migrates a hosted database, rotates credentials, or mutates Git.",
  );
}

if (fullValidation) {
  // validate owns one build, the scan/rendered receipts, and these nested gates.
  // Keep unbundled verification and risk reviews; never discard coverage.
  const included = new Set([
    "build", "bundle:scan", "content:attest", "copy:check", "copy:test",
    "db:local:migrate:clean", "docs:check", "lint", "security:audit",
    "test:backend", "test:content", "test:local-dx", "test:maintenance-skill",
    "test:rendered", "travel:geography:check", "typecheck",
  ].map((command) => `npm run ${command}`));
  const additional = checks.filter((check) => !included.has(check));
  checks.splice(0, checks.length, "npm run validate", ...additional);
}

if (mode === "full" || dependencyChanged || runtimePlan?.areas.includes("full")) {
  addCheck("npm run browser:release:existing");
  // The conservative release suite does not automatically include dormant
  // Simulation. Keep its explicit regression scope when its source changed.
  if (browserScopes.has("simulation")) addCheck("npm run browser:simulation:existing");
} else if (browserScopes.size) {
  if (!fullValidation) addCheck("npm run build"); // Browser-only edits still need a build.
  const commands = {
    public: "browser:public:existing",
    "room-smoke": "browser:room:existing",
    simulation: "browser:simulation:existing",
    travel: "browser:travel:existing",
  };
  for (const scope of browserScopes) addCheck(`npm run ${commands[scope]}`);
}

console.log("Maintenance change plan");
console.log(`Repository: ${root}`);
console.log(`Paths: ${paths.length}`);
for (const value of paths) console.log(`  - ${value}`);
console.log(`Base: ${baseRef === null ? "working tree" : `${baseRef} (${baseCommit})`}`);
console.log(`PR Gate path lane: ${ciPlan?.lane ?? "none"}`);
console.log("Domains:");
if (domains.size) {
  for (const domain of [...domains].sort()) console.log(`  - ${domain}`);
} else {
  console.log("  - none");
}

if (violations.length) {
  console.error("\nGuardrail violations:");
  for (const value of violations) console.error(`  - ${value}`);
}
if (warnings.length) {
  console.warn("\nWarnings:");
  for (const value of warnings) console.warn(`  - ${value}`);
}
if (notes.length) {
  console.log("\nNotes:");
  for (const value of notes) console.log(`  - ${value}`);
}

console.log("\nChecks:");
if (checks.length) {
  for (const command of checks) console.log(`  - ${command}`);
} else {
  console.log("  - No application checks selected for these paths.");
}

if (violations.length) process.exit(1);
if (mode === "plan") process.exit(0);

for (const command of checks) {
  console.log(`\n> ${command}`);
  const result = spawnSync(command, {
    cwd: root,
    shell: true,
    stdio: "inherit",
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
