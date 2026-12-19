import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { reviewedExports } from "../.agents/skills/maintain-anish-site/scripts/reabd-exports.mjs";

import {
  assertActiveActionsWorkflow,
  assertReleaseMarker,
  assertProductionDeployment,
  assertRequiredValidationRuns,
  assertOwnerLocalEvidenceReceipt,
  assertReleaseValidationEvidence,
  assertVerifiedActionsRun,
  exactMigrationNames,
  exactVersionIds,
  githubRepositoryFromRemoteUrl,
  githubActionsValidationEvidence,
  LOCAL_RELEASE_EVIDENCE_PATH,
  OWNER_LOCAL_RELEASE_CONFIRMATION,
  OWNER_LOCAL_RESULTS,
  OWNER_LOCAL_TOOL_VERSIONS,
  ownerLocalEvidencePayloadSha256,
  parseRemoteReleaseMarker,
  publicationCheckpointForPlan,
  REQUIRED_VALIDATION_RUNS,
  readOwnerLocalEvidenceReceipt,
  RELEASE_EVIDENCE_MODES,
  selectedReleaseEvidenceMode,
  requireExactUploadedVersion,
  requiredPlaySmokeTests,
  releaseTravelHealthMatches,
  ROOM_PLAY_SMOKE_TESTS,
  TRAVEL_PLAY_SMOKE_TEST,
  runGuardedMigration,
  simulationReleaseRecord,
  assertSimulationReleaseRecord,
} from "../scripts/lib/release-contract.mjs";
import {
  assertPinnedProductionResources,
  assertPublicReleaseConfig,
  expectedPublicReleaseConfig,
} from "../scripts/lib/release-config-contract.mjs";
import {
  assertReleaseBranch,
  exactReleaseVersion,
  matchingReleaseVersion,
  releaseBranchForVersion,
} from "../scripts/lib/release-version.mjs";
import {
  assertTriggerDeploymentReceipt,
  createTriggerDeploymentReceipt,
  expectedNonVersionedTriggerSettings,
} from "../scripts/lib/release-trigger-contract.mjs";
import {
  buildDeployableArtifactManifest,
  verifyDeployableArtifactManifest,
} from "../scripts/lib/deployable-artifact-contract.mjs";

function ownerLocalReceiptFixture({
  head = "a".repeat(40),
  repository = "ash0ts/anish-shah-work-in-public",
  ref = "refs/heads/main",
  artifactSetSha256 = "b".repeat(64),
  deployableManifestSha256 = "c".repeat(64),
  releaseBuildCheckpointSha256 = "d".repeat(64),
} = {}) {
  const timestamps = {
    validate: ["2026-08-24T12:00:00.000Z", "2026-08-24T12:10:00.000Z"],
    gitleaks: ["2026-08-24T12:10:01.000Z", "2026-08-24T12:11:00.000Z"],
    browser: ["2026-08-24T12:11:01.000Z", "2026-08-24T12:30:00.000Z"],
  };
  const receipt = {
    schemaVersion: "1.0",
    mode: RELEASE_EVIDENCE_MODES.ownerLocal,
    repository,
    ref,
    commitSha: head,
    completedAt: timestamps.browser[1],
    tools: { ...OWNER_LOCAL_TOOL_VERSIONS },
    artifact: {
      artifactSetSha256,
      deployableManifestSha256,
      releaseBuildCheckpointSha256,
    },
    results: Object.fromEntries(
      Object.entries(OWNER_LOCAL_RESULTS).map(([key, definition], index) => [
        key,
        {
          ...definition,
          status: "pass",
          startedAt: timestamps[key][0],
          completedAt: timestamps[key][1],
          exitCode: 0,
          outputSha256: String(index + 1).repeat(64),
          artifactSetSha256,
        },
      ]),
    ),
  };
  receipt.payloadSha256 = ownerLocalEvidencePayloadSha256(receipt);
  const receiptBytes = Buffer.from(`${JSON.stringify(receipt, null, 2)}\n`);
  return {
    receipt,
    receiptBytes,
    expected: {
      head,
      repository,
      ref,
      artifact: receipt.artifact,
      notBefore: "2026-08-24T11:59:00.000Z",
      notAfter: "2026-08-24T12:31:00.000Z",
    },
  };
}

function validReleaseConfigFixture() {
  const head = "a".repeat(40);
  const contentVersion = "b".repeat(16);
  const packageVersion = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  ).version;
  const productionD1Id = [
    "b9dbe711", "1cb2", "4d9d", "b8a9", "e8c9817a8284",
  ].join("-");
  const productionKvId = ["ffa5a21ac0794aa0", "b6dfc0b5d1bb3c71"].join("");
  const productionAudience = [
    "d4e795ec79fe4cb854aad43bd5d22722",
    "75505c6054f218fde92f6b633ca5c735",
  ].join("");
  const environment = {
    PUBLIC_SITE_URL: "https://anish-shah-is.online",
    CF_ACCESS_TEAM_DOMAIN: "https://example.cloudflareaccess.com",
    OWNER_EMAILS: "owner@example.com",
    CF_ACCESS_AUD: productionAudience,
    CLOUDFLARE_D1_DATABASE_ID: productionD1Id,
    CLOUDFLARE_D1_DATABASE_NAME: "anish-shah-work-in-public",
    CLOUDFLARE_PUBLICATION_CACHE_ID: productionKvId,
    SIMULATION_EXPERIENCE_MODE: "disabled",
    SIMULATION_AI_MODE: "authored-only",
    TRAVEL_ATLAS_MODE: "disabled",
    RELEASE_VERSION: packageVersion,
  };
  const expected = expectedPublicReleaseConfig(environment, {
    head,
    contentVersion,
    packageVersion,
  });
  return {
    environment,
    expected,
    config: {
      main: "index.js",
      compatibility_date: "2026-07-31",
      compatibility_flags: ["nodejs_compat"],
      jsx_factory: "React.createElement",
      jsx_fragment: "React.Fragment",
      no_bundle: true,
      rules: [{ type: "ESModule", globs: ["**/*.js", "**/*.mjs"] }],
      assets: {
        binding: "ASSETS",
        run_worker_first: [...reviewedExports.keys()].map((file) => file.slice("public".length)),
        directory: "../client",
      },
      name: "anish-shah-work-in-public",
      topLevelName: "anish-shah-work-in-public",
      account_id: expected.accountId,
      workers_dev: false,
      preview_urls: false,
      routes: [{ pattern: "anish-shah-is.online", custom_domain: true }],
      d1_databases: [
        {
          binding: "DB",
          database_id: expected.databaseId,
          database_name: expected.databaseName,
          migrations_dir: "../../drizzle",
        },
      ],
      kv_namespaces: [
        { binding: "PUBLICATION_CACHE", id: expected.publicationCacheId },
      ],
      r2_buckets: [
        { binding: "TRAVEL_MEDIA", bucket_name: "anish-shah-travel-media" },
      ],
      images: { binding: "IMAGES" },
      analytics_engine_datasets: [{ binding: "SITE_MEASUREMENT", dataset: "portfolio_measurement_v1" }],
      limits: { cpu_ms: 5_000 },
      ratelimits: [
        ["SITE_MEASUREMENT_RATE_LIMITER", "88001008", 60],
        ["WORK_RATE_LIMITER", "88001007", 120],
        ["OWNER_RATE_LIMITER", "88001001", 30],
        ["ARTWORK_RATE_LIMITER", "88001002", 120],
        ["PROMOTION_RATE_LIMITER", "88001003", 6],
        ["OAUTH_CALLBACK_RATE_LIMITER", "88001004", 20],
        ["SIMULATION_RATE_LIMITER", "88001005", 12],
        ["TRAVEL_MEDIA_RATE_LIMITER", "88001006", 180],
      ].map(([name, namespace_id, limit]) => ({
        name,
        namespace_id,
        simple: { limit, period: 60 },
      })),
      vars: {
        AUTH_MODE: "cloudflare_access",
        CF_ACCESS_AUD: expected.audiences,
        CF_ACCESS_TEAM_DOMAIN: expected.teamDomain,
        NODE_ENV: "production",
        OWNER_EMAILS: expected.ownerEmails,
        PRODUCTION_SITE_URL: expected.siteUrl,
        SITE_URL: expected.siteUrl,
        STEAM_DATA_STORAGE_COUNTRIES: "United States",
        RELEASE_SHA: head,
        RELEASE_VERSION: packageVersion,
        CONTENT_VERSION: contentVersion,
        PUBLIC_CONTENT_MODE: "d1_kv_required",
        DEPLOYMENT_TIER: "production",
        SIMULATION_EXPERIENCE_MODE: expected.simulationExperienceMode,
        SIMULATION_AI_MODE: expected.simulationAiMode,
        SIMULATION_PROVIDER: "anthropic",
        SIMULATION_MODEL: "claude-sonnet-5",
        TRAVEL_ATLAS_MODE: expected.travelAtlasMode,
      },
      observability: {
        enabled: true,
        head_sampling_rate: 1,
        logs: { enabled: true, invocation_logs: false },
      },
      triggers: { crons: ["17 * * * *"] },
    },
  };
}

test("production release resources must match the pinned deployment contract", () => {
  const { expected } = validReleaseConfigFixture();
  assert.doesNotThrow(() =>
    assertPinnedProductionResources({
      databaseId: expected.databaseId,
      publicationCacheId: expected.publicationCacheId,
      audiences: expected.audiences.split(","),
    }),
  );
  assert.throws(
    () =>
      assertPinnedProductionResources({
        databaseId: "00000000-0000-4000-8000-000000000000",
        publicationCacheId: expected.publicationCacheId,
        audiences: expected.audiences.split(","),
      }),
    /pinned deployment contract/,
  );
  assert.throws(
    () =>
      assertPinnedProductionResources({
        databaseId: expected.databaseId,
        publicationCacheId: expected.publicationCacheId,
        audiences: [expected.audiences, "second-access-audience"],
      }),
    /pinned deployment contract/,
  );
});

test("release versions are exact SemVer and must match package.json", () => {
  assert.equal(exactReleaseVersion("2.0.0-rc.1"), "2.0.0-rc.1");
  assert.equal(exactReleaseVersion("2.0.0+build.7"), "2.0.0+build.7");
  for (const invalid of ["v2.0.0", "2.0", "2.0.0-01", " 2.0.0", "2.0.0 "]) {
    assert.throws(() => exactReleaseVersion(invalid), /exact SemVer/);
  }
  assert.throws(
    () => matchingReleaseVersion("2.0.0-rc.2", "2.0.0-rc.1"),
    /exactly match package\.json/,
  );
  const { environment, expected } = validReleaseConfigFixture();
  assert.throws(
    () => expectedPublicReleaseConfig(
      { ...environment, RELEASE_VERSION: "2.0.0-rc.2" },
      {
        head: expected.head,
        contentVersion: expected.contentVersion,
        packageVersion: expected.releaseVersion,
      },
    ),
    /exactly match package\.json/,
  );
});

test("staging release branches match the stable SemVer line", () => {
  assert.equal(releaseBranchForVersion("2.0.0-rc.1"), "release/2.0.0");
  assert.equal(releaseBranchForVersion("2.0.0+build.7"), "release/2.0.0");
  assert.equal(
    assertReleaseBranch("release/2.0.0", "2.0.0-rc.1"),
    "release/2.0.0",
  );
  assert.throws(
    () => assertReleaseBranch("codex/feature", "2.0.0-rc.1"),
    /require branch release\/2\.0\.0/,
  );
});

test("production release configuration rejects unexpected Worker bindings", () => {
  const { config, expected } = validReleaseConfigFixture();
  assert.throws(
    () =>
      assertPublicReleaseConfig(
        {
          ...config,
          services: [{ binding: "UNREVIEWED", service: "other-worker" }],
        },
        expected,
      ),
    /exact public-release boundary/,
  );
});

test("production routes only the five reviewed MP4s through the Worker first", () => {
  const { config, expected } = validReleaseConfigFixture();
  const paths = config.assets.run_worker_first;
  assert.equal(paths.length, 5);
  assert.doesNotThrow(() => assertPublicReleaseConfig(config, expected));
  for (const assets of [
    { directory: "../client" },
    { ...config.assets, binding: "OTHER" },
    { ...config.assets, run_worker_first: true },
    { ...config.assets, run_worker_first: ["/assets/play/projects/reabd/*"] },
    { ...config.assets, run_worker_first: [...paths, "/assets/card/portfolio.svg"] },
    { ...config.assets, run_worker_first: paths.slice(1) },
  ]) {
    assert.throws(
      () => assertPublicReleaseConfig({ ...config, assets }, expected),
      /exact public-release boundary/,
    );
  }
});

test("production release configuration pins CPU and filtered Work limits", () => {
  const { config, expected } = validReleaseConfigFixture();
  for (const limits of [undefined, {}, { cpu_ms: 300_000 }, { cpu_ms: 5_000, subrequests: 1000 }]) {
    assert.throws(() => assertPublicReleaseConfig({ ...config, limits }, expected));
  }
  for (const change of ["remove", "weaken"]) {
    const ratelimits = config.ratelimits.flatMap((entry) => entry.name !== "WORK_RATE_LIMITER"
      ? [entry]
      : change === "remove" ? [] : [{ ...entry, simple: { limit: 1000, period: 60 } }]);
    assert.throws(() => assertPublicReleaseConfig({ ...config, ratelimits }, expected));
  }
});

test("release parsers return exact migration and Worker version identifiers", () => {
  assert.deepEqual(
    exactMigrationNames("pending 0005_steady_publication_guard.sql; unrelated.sql"),
    ["0005_steady_publication_guard.sql"],
  );
  const version = "dc8dcd28-271b-4367-9840-6c244f84cb40";
  assert.deepEqual(exactVersionIds(`prefix ${version} suffix`), [version]);
  assert.throws(
    () => requireExactUploadedVersion(`prefix ${version.slice(0, 12)} suffix`, version),
    /not present/,
  );
});

test("release preflight rejects a configuration that weakens production boundaries", () => {
  const { config, environment, expected } = validReleaseConfigFixture();
  assert.doesNotThrow(() => assertPublicReleaseConfig(config, expected));
  assert.equal(expected.simulationExperienceMode, "disabled");
  assert.equal(expected.simulationAiMode, "authored-only");
  assert.equal(expected.travelAtlasMode, "disabled");
  assert.equal(
    expected.releaseVersion,
    JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version,
  );
  assert.throws(
    () =>
      expectedPublicReleaseConfig(
        { ...environment, SIMULATION_EXPERIENCE_MODE: "experimental" },
        { head: expected.head, contentVersion: expected.contentVersion, packageVersion: expected.releaseVersion },
      ),
    /disabled, coming-soon, or campaign-v1/,
  );
  const comingSoon = expectedPublicReleaseConfig(
    {
      ...environment,
      SIMULATION_EXPERIENCE_MODE: "coming-soon",
      SIMULATION_AI_MODE: "authored-only",
    },
    {
      head: expected.head,
      contentVersion: expected.contentVersion,
      packageVersion: expected.releaseVersion,
    },
  );
  assert.equal(comingSoon.simulationExperienceMode, "coming-soon");
  assert.equal(comingSoon.simulationAiMode, "authored-only");
  assert.throws(
    () =>
      expectedPublicReleaseConfig(
        {
          ...environment,
          SIMULATION_EXPERIENCE_MODE: "coming-soon",
          SIMULATION_AI_MODE: "live",
        },
        {
          head: expected.head,
          contentVersion: expected.contentVersion,
          packageVersion: expected.releaseVersion,
        },
      ),
    /disabled or coming-soon production simulation must use authored-only/,
  );
  assert.throws(
    () =>
      expectedPublicReleaseConfig(
        {
          ...environment,
          SIMULATION_EXPERIENCE_MODE: "campaign-v1",
          SIMULATION_AI_MODE: "authored-only",
        },
        { head: expected.head, contentVersion: expected.contentVersion, packageVersion: expected.releaseVersion },
      ),
    /enabled production simulation must use live AI/,
  );
  assert.throws(
    () =>
      expectedPublicReleaseConfig(
        { ...environment, TRAVEL_ATLAS_MODE: "experimental" },
        { head: expected.head, contentVersion: expected.contentVersion, packageVersion: expected.releaseVersion },
      ),
    /disabled or atlas-v1/,
  );
  assert.throws(
    () =>
      assertPublicReleaseConfig(
        { ...config, vars: { ...config.vars, NODE_ENV: "development" } },
        expected,
      ),
    /exact public-release boundary/,
  );
  assert.throws(
    () =>
      assertPublicReleaseConfig(
        { ...config, account_id: "f".repeat(32) },
        expected,
      ),
    /exact public-release boundary/,
  );
  assert.throws(
    () =>
      assertPublicReleaseConfig(
        { ...config, workers_dev: true },
        expected,
      ),
    /exact public-release boundary/,
  );
  assert.throws(
    () =>
      assertPublicReleaseConfig(
        { ...config, routes: [] },
        expected,
      ),
    /exact public-release boundary/,
  );
  assert.throws(
    () =>
      assertPublicReleaseConfig(
        { ...config, vars: { ...config.vars, AUTH_MODE: "sites" } },
        expected,
      ),
    /exact public-release boundary/,
  );
  assert.throws(
    () =>
      assertPublicReleaseConfig(
        { ...config, d1_databases: [] },
        expected,
      ),
    /exact public-release boundary/,
  );
});

test("simulation release evidence is sanitized and bound to the hosted model", () => {
  const enabledConfig = {
    vars: {
      SIMULATION_EXPERIENCE_MODE: "campaign-v1",
      SIMULATION_AI_MODE: "live",
      SIMULATION_PROVIDER: "anthropic",
      SIMULATION_MODEL: "claude-sonnet-5",
    },
  };
  const record = simulationReleaseRecord({
    campaignVersion: "meet-me-4n1sh-v1",
    experienceMode: "campaign-v1",
    aiMode: "live",
    provider: "anthropic",
    model: "claude-sonnet-5",
    approvedProviders: "spotify,discogs",
    approvalStateDigest: "A".repeat(64),
  });
  assert.deepEqual(record, {
    campaignVersion: "meet-me-4n1sh-v1",
    experienceMode: "campaign-v1",
    aiMode: "live",
    provider: "anthropic",
    model: "claude-sonnet-5",
    approvedProviders: ["discogs", "spotify"],
    approvalStateDigest: "a".repeat(64),
  });
  assert.deepEqual(
    assertSimulationReleaseRecord(record, {
      config: enabledConfig,
      campaignVersion: "meet-me-4n1sh-v1",
    }),
    record,
  );
  assert.throws(
    () =>
      simulationReleaseRecord({
        ...record,
        approvedProviders: [],
      }),
    /requires approved provider names/,
  );
  assert.throws(
    () =>
      simulationReleaseRecord({
        ...record,
        approvedProviders: ["spotify", "private-provider"],
      }),
    /unknown or repeated provider/,
  );
  assert.throws(
    () =>
      assertSimulationReleaseRecord(
        { ...record, approvalReference: "owner-only approval note" },
        {
          config: enabledConfig,
          campaignVersion: "meet-me-4n1sh-v1",
        },
      ),
    /malformed/,
  );
});

test("non-campaign simulation releases reject stale approval or live-AI evidence", () => {
  for (const experienceMode of ["disabled", "coming-soon"]) {
    const record = simulationReleaseRecord({
      campaignVersion: "meet-me-4n1sh-v1",
      experienceMode,
      aiMode: "authored-only",
      provider: "anthropic",
      model: "claude-sonnet-5",
    });
    assert.equal(record.experienceMode, experienceMode);
    assert.deepEqual(record.approvedProviders, []);
    assert.equal(record.approvalStateDigest, null);
    assert.throws(
      () =>
        simulationReleaseRecord({
          ...record,
          aiMode: "live",
        }),
      /cannot carry live AI/,
    );
    assert.throws(
      () =>
        simulationReleaseRecord({
          ...record,
          approvedProviders: ["spotify"],
          approvalStateDigest: "b".repeat(64),
        }),
      /cannot carry live AI or provider-approval evidence/,
    );
  }
});

test("non-versioned trigger reconciliation is bound to the exact cutover release", () => {
  const { config } = validReleaseConfigFixture();
  const head = "a".repeat(40);
  const configSha256 = "c".repeat(64);
  const appliedAt = "2026-08-03T19:00:00.000Z";
  assert.deepEqual(expectedNonVersionedTriggerSettings(config), {
    workerName: "anish-shah-work-in-public",
    canonicalOrigin: "https://anish-shah-is.online",
    routes: [
      { pattern: "anish-shah-is.online", customDomain: true },
    ],
    workersDev: false,
    previewUrls: false,
    crons: ["17 * * * *"],
  });

  const receipt = createTriggerDeploymentReceipt({
    head,
    configSha256,
    config,
    appliedAt,
  });
  assert.deepEqual(
    assertTriggerDeploymentReceipt(receipt, {
      head,
      configSha256,
      config,
      notBefore: "2026-08-03T18:59:59.000Z",
    }),
    receipt,
  );
  assert.throws(
    () =>
      assertTriggerDeploymentReceipt(receipt, {
        head: "d".repeat(40),
        configSha256,
        config,
      }),
    /missing, stale, or does not match/,
  );
  assert.throws(
    () =>
      assertTriggerDeploymentReceipt(receipt, {
        head,
        configSha256,
        config: { ...config, preview_urls: true },
      }),
    /exact domain-cutover contract/,
  );
  assert.throws(
    () =>
      assertTriggerDeploymentReceipt(receipt, {
        head,
        configSha256,
        config,
        notBefore: "2026-08-03T19:00:01.000Z",
      }),
    /predate this release plan/,
  );
});

test("deployable artifact manifest rejects one changed ignored build asset", async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "anish-deployable-"));
  try {
    mkdirSync(path.join(directory, "dist/client"), { recursive: true });
    mkdirSync(path.join(directory, "dist/server"), { recursive: true });
    writeFileSync(path.join(directory, "dist/client/app.js"), "safe-client\n");
    writeFileSync(path.join(directory, "dist/server/worker.js"), "safe-worker\n");
    const manifest = await buildDeployableArtifactManifest(directory);
    assert.equal(manifest.fileCount, 2);
    await assert.doesNotReject(() =>
      verifyDeployableArtifactManifest(directory, manifest),
    );
    writeFileSync(path.join(directory, "dist/client/app.js"), "changed-client\n");
    await assert.rejects(
      () => verifyDeployableArtifactManifest(directory, manifest),
      /do not match the prepared deterministic manifest/,
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("pending migration mismatch stops before mutation", async () => {
  let applied = false;
  await assert.rejects(
    () =>
      runGuardedMigration({
        planned: ["0005_expected.sql"],
        listPending: async () => ["0006_unreviewed.sql"],
        apply: async () => {
          applied = true;
        },
      }),
    /do not exactly match/,
  );
  assert.equal(applied, false);
});

test("matching migration is applied once and post-apply state is verified", async () => {
  let listCalls = 0;
  let applyCalls = 0;
  const result = await runGuardedMigration({
    planned: ["0005_expected.sql"],
    listPending: async () =>
      listCalls++ === 0 ? ["0005_expected.sql"] : [],
    apply: async () => {
      applyCalls += 1;
    },
  });
  assert.deepEqual(result, { applied: true });
  assert.equal(applyCalls, 1);
  assert.equal(listCalls, 2);
});

test("a migration remaining after apply fails the release", async () => {
  await assert.rejects(
    () =>
      runGuardedMigration({
        planned: ["0005_expected.sql"],
        listPending: async () => ["0005_expected.sql"],
        apply: async () => {},
      }),
    /remain after apply/,
  );
});

test("GitHub evidence must be successful and bind the exact SHA and URL", () => {
  const evidence = {
    headSha: "a".repeat(40),
    conclusion: "success",
    name: "Validate",
    url: "https://github.com/example/repo/actions/runs/123",
  };
  assert.doesNotThrow(() =>
    assertVerifiedActionsRun(evidence, {
      head: evidence.headSha,
      url: `${evidence.url}/`,
      name: "Validate",
    }),
  );
  assert.throws(
    () =>
      assertVerifiedActionsRun(
        { ...evidence, conclusion: "failure" },
        { head: evidence.headSha, url: evidence.url, name: "Validate" },
      ),
    /not the required successful validation/,
  );
  assert.throws(
    () =>
      assertVerifiedActionsRun(evidence, {
        head: evidence.headSha,
        url: evidence.url,
        name: "CodeQL",
      }),
    /required successful validation/,
  );
});

test("release evidence requires four distinct exact-commit quality runs", () => {
  const head = "a".repeat(40);
  const runs = REQUIRED_VALIDATION_RUNS.map(({
    kind,
    name,
    workflowPath,
  }, index) => ({
    kind,
    name,
    headSha: head,
    conclusion: "success",
    url: `https://github.com/example/repo/actions/runs/${101 + index}`,
    event: kind === "browser" ? "workflow_dispatch" : "pull_request",
    workflowDatabaseId: 401 + index,
    workflowPath,
    workflowState: "active",
  }));
  assert.doesNotThrow(() => assertRequiredValidationRuns(runs, head));
  assert.throws(
    () => assertRequiredValidationRuns(runs.slice(0, 3), head),
    /Validate, Gitleaks, CodeQL, and Browser Quality/,
  );
  assert.throws(
    () =>
      assertRequiredValidationRuns(
        runs.map((run, index) =>
          index === 3 ? { ...run, url: runs[0].url } : run,
        ),
        head,
      ),
    /distinct/,
  );
  assert.throws(
    () => assertRequiredValidationRuns(runs, head, "different/repository"),
    /configured upstream repository/,
  );
  assert.throws(
    () => assertRequiredValidationRuns(
      runs.map((run) =>
        run.kind === "browser" ? { ...run, event: "pull_request" } : run,
      ),
      head,
    ),
    /manual workflow_dispatch/,
  );
  assert.throws(
    () => assertRequiredValidationRuns(
      runs.map((run) =>
        run.kind === "validate"
          ? { ...run, workflowPath: ".github/workflows/browser-quality.yml" }
          : run,
      ),
      head,
    ),
    /exact active/,
  );
  assert.throws(
    () => assertRequiredValidationRuns(
      runs.map((run) =>
        run.kind === "gitleaks"
          ? { ...run, workflowState: "disabled_manually" }
          : run,
      ),
      head,
    ),
    /exact active/,
  );
  assert.throws(
    () => assertRequiredValidationRuns(
      runs.map((run) =>
        run.kind === "codeql"
          ? { ...run, workflowDatabaseId: runs[0].workflowDatabaseId }
          : run,
      ),
      head,
    ),
    /exact active/,
  );
});

test("owner-local evidence binds three fixed gates to one exact artifact", () => {
  const fixture = ownerLocalReceiptFixture();
  const evidence = assertOwnerLocalEvidenceReceipt(
    fixture.receipt,
    fixture.receiptBytes,
    fixture.expected,
  );
  assert.deepEqual(evidence, {
    mode: "owner-local",
    ownerConfirmed: true,
    receiptPath: LOCAL_RELEASE_EVIDENCE_PATH,
    receiptSha256: /^[a-f0-9]{64}$/u.test(evidence.receiptSha256)
      ? evidence.receiptSha256
      : null,
    payloadSha256: fixture.receipt.payloadSha256,
    completedAt: fixture.receipt.completedAt,
    localResults: ["validate", "gitleaks", "browser"],
    githubResults: ["codeql"],
  });

  for (const mutate of [
    (receipt) => {
      receipt.commitSha = "f".repeat(40);
    },
    (receipt) => {
      receipt.ref = "refs/heads/codex/untrusted";
    },
    (receipt) => {
      receipt.artifact.artifactSetSha256 = "e".repeat(64);
    },
    (receipt) => {
      receipt.results.browser.status = "failed";
    },
    (receipt) => {
      delete receipt.results.gitleaks;
    },
    (receipt) => {
      receipt.tools.node = "v24.18.1";
    },
  ]) {
    const changed = structuredClone(fixture.receipt);
    mutate(changed);
    assert.throws(
      () =>
        assertOwnerLocalEvidenceReceipt(
          changed,
          Buffer.from(`${JSON.stringify(changed, null, 2)}\n`),
          fixture.expected,
        ),
      /owner-local/i,
    );
  }
});

test("owner-local evidence requires an explicit unambiguous owner selection", () => {
  assert.equal(selectedReleaseEvidenceMode({}), "github-actions");
  assert.equal(
    selectedReleaseEvidenceMode({
      RELEASE_EVIDENCE_MODE: "owner-local",
      RELEASE_OWNER_LOCAL_CONFIRMATION: OWNER_LOCAL_RELEASE_CONFIRMATION,
      RELEASE_CODEQL_RUNNER_LABEL: "anish-release-a1b2c3d4e5f6",
    }),
    "owner-local",
  );
  assert.throws(
    () =>
      selectedReleaseEvidenceMode({
        RELEASE_EVIDENCE_MODE: "owner-local",
        RELEASE_OWNER_LOCAL_CONFIRMATION: OWNER_LOCAL_RELEASE_CONFIRMATION,
      }),
    /requires RELEASE_CODEQL_RUNNER_LABEL/,
  );
  assert.throws(
    () =>
      selectedReleaseEvidenceMode({
        RELEASE_EVIDENCE_MODE: "owner-local",
        RELEASE_CODEQL_RUNNER_LABEL: "anish-release-a1b2c3d4e5f6",
      }),
    /requires RELEASE_OWNER_LOCAL_CONFIRMATION/,
  );
  assert.throws(
    () =>
      selectedReleaseEvidenceMode({
        RELEASE_EVIDENCE_MODE: "owner-local",
        RELEASE_OWNER_LOCAL_CONFIRMATION: OWNER_LOCAL_RELEASE_CONFIRMATION,
        RELEASE_CODEQL_RUNNER_LABEL: "anish-release-a1b2c3d4e5f6",
        RELEASE_BROWSER_URL:
          "https://github.com/example/repo/actions/runs/123",
      }),
    /must be unset/,
  );
  assert.throws(
    () =>
      selectedReleaseEvidenceMode({
        RELEASE_OWNER_LOCAL_CONFIRMATION: OWNER_LOCAL_RELEASE_CONFIRMATION,
      }),
    /valid only in owner-local/,
  );
});

test("owner-local validation still requires one exact CodeQL Actions run", () => {
  const fixture = ownerLocalReceiptFixture();
  const localEvidence = assertOwnerLocalEvidenceReceipt(
    fixture.receipt,
    fixture.receiptBytes,
    fixture.expected,
  );
  const codeqlDefinition = REQUIRED_VALIDATION_RUNS.find(
    ({ kind }) => kind === "codeql",
  );
  const codeqlRun = {
    kind: "codeql",
    name: "CodeQL",
    headSha: fixture.expected.head,
    conclusion: "success",
    url: "https://github.com/ash0ts/anish-shah-work-in-public/actions/runs/103",
    event: "workflow_dispatch",
    workflowDatabaseId: 403,
    workflowPath: codeqlDefinition.workflowPath,
    workflowState: "active",
    runner: {
      jobDatabaseId: 504,
      jobName: "analyze",
      jitLabel: "anish-release-a1b2c3d4e5f6",
      labels: [
        "anish-release-a1b2c3d4e5f6",
        "linux",
        "self-hosted",
        "x64",
      ],
    },
  };
  assert.deepEqual(
    assertReleaseValidationEvidence(localEvidence, [codeqlRun], {
      ...fixture.expected,
      localReceipt: fixture.receipt,
      localReceiptBytes: fixture.receiptBytes,
    }),
    localEvidence,
  );
  assert.throws(
    () =>
      assertReleaseValidationEvidence(localEvidence, [], {
        ...fixture.expected,
        localReceipt: fixture.receipt,
        localReceiptBytes: fixture.receiptBytes,
      }),
    /CodeQL/,
  );
  assert.throws(
    () =>
      assertReleaseValidationEvidence(
        localEvidence,
        [{ ...codeqlRun, event: "push" }],
        {
          ...fixture.expected,
          localReceipt: fixture.receipt,
          localReceiptBytes: fixture.receiptBytes,
        },
      ),
    /workflow_dispatch CodeQL/,
  );
  assert.throws(
    () =>
      assertReleaseValidationEvidence(
        localEvidence,
        [{
          ...codeqlRun,
          runner: { ...codeqlRun.runner, labels: ["linux", "x64"] },
        }],
        {
          ...fixture.expected,
          localReceipt: fixture.receipt,
          localReceiptBytes: fixture.receiptBytes,
        },
      ),
    /disposable Linux x64 runner/,
  );
  const changedBytes = Buffer.from(
    `${JSON.stringify(fixture.receipt)}\n`,
  );
  assert.throws(
    () =>
      assertReleaseValidationEvidence(localEvidence, [codeqlRun], {
        ...fixture.expected,
        localReceipt: fixture.receipt,
        localReceiptBytes: changedBytes,
      }),
    /unavailable or noncanonical/,
  );
});

test("GitHub Actions remains the unambiguous default validation record", () => {
  const head = "a".repeat(40);
  const runs = REQUIRED_VALIDATION_RUNS.map((definition, index) => ({
    ...definition,
    headSha: head,
    conclusion: "success",
    url: `https://github.com/example/repo/actions/runs/${201 + index}`,
    event: definition.kind === "browser" ? "workflow_dispatch" : "push",
    workflowDatabaseId: 501 + index,
    workflowState: "active",
  }));
  const evidence = githubActionsValidationEvidence();
  assert.deepEqual(
    assertReleaseValidationEvidence(evidence, runs, {
      head,
      repository: "example/repo",
    }),
    evidence,
  );
  assert.throws(
    () =>
      assertReleaseValidationEvidence(
        { ...evidence, ownerConfirmed: true },
        runs,
        { head, repository: "example/repo" },
      ),
    /malformed/,
  );
});

test("owner-local receipt reader rejects missing, symlinked, or broad files", async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "anish-local-evidence-"));
  try {
    await assert.rejects(
      () => readOwnerLocalEvidenceReceipt(directory),
      /missing/,
    );
    const fixture = ownerLocalReceiptFixture();
    const receiptPath = path.join(directory, LOCAL_RELEASE_EVIDENCE_PATH);
    mkdirSync(path.dirname(receiptPath), { recursive: true });
    writeFileSync(receiptPath, fixture.receiptBytes, { mode: 0o644 });
    await assert.rejects(
      () => readOwnerLocalEvidenceReceipt(directory),
      /regular 0600 file/,
    );
    rmSync(receiptPath);
    writeFileSync(receiptPath, fixture.receiptBytes, { mode: 0o600 });
    await assert.doesNotReject(() => readOwnerLocalEvidenceReceipt(directory));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("workflow evidence resolves to its fixed active workflow identity", () => {
  const requirement = REQUIRED_VALIDATION_RUNS.find(
    ({ kind }) => kind === "validate",
  );
  const workflow = {
    id: 401,
    name: requirement.name,
    path: requirement.workflowPath,
    state: "active",
  };
  assert.deepEqual(
    assertActiveActionsWorkflow(workflow, {
      workflowDatabaseId: 401,
      name: requirement.name,
      workflowPath: requirement.workflowPath,
    }),
    {
      workflowDatabaseId: 401,
      workflowPath: requirement.workflowPath,
      workflowState: "active",
    },
  );
  for (const invalid of [
    { ...workflow, id: 402 },
    { ...workflow, name: "Other" },
    { ...workflow, path: ".github/workflows/other.yml" },
    { ...workflow, state: "disabled_manually" },
  ]) {
    assert.throws(
      () => assertActiveActionsWorkflow(invalid, {
        workflowDatabaseId: 401,
        name: requirement.name,
        workflowPath: requirement.workflowPath,
      }),
      /exact active/,
    );
  }
});

test("every release requires registry-derived room smoke evidence", () => {
  const base = ["public_routes", "security_headers"];
  assert.deepEqual(
    requiredPlaySmokeTests(base),
    [...base, ...ROOM_PLAY_SMOKE_TESTS],
  );
  assert.deepEqual(
    requiredPlaySmokeTests(base, { travelEnabled: true }),
    [...base, ...ROOM_PLAY_SMOKE_TESTS, TRAVEL_PLAY_SMOKE_TEST],
  );
  assert.throws(() => requiredPlaySmokeTests(base, { travelEnabled: "yes" }), /switch/);
});

test("production Travel health requires a current, nonempty atlas publication", () => {
  const currentAtlas = {
    mode: "atlas-v1",
    configured: true,
    activePublication: {
      contentHash: "a".repeat(64),
      counts: { trips: 1 },
    },
    cleanupHeartbeat: { status: "current" },
  };

  assert.equal(releaseTravelHealthMatches(currentAtlas, "atlas-v1"), true);
  assert.equal(
    releaseTravelHealthMatches({ mode: "disabled" }, "disabled"),
    true,
  );

  for (const travel of [
    { ...currentAtlas, configured: false },
    { ...currentAtlas, activePublication: null },
    {
      ...currentAtlas,
      activePublication: { ...currentAtlas.activePublication, contentHash: "short" },
    },
    {
      ...currentAtlas,
      activePublication: { ...currentAtlas.activePublication, counts: { trips: 0 } },
    },
    { ...currentAtlas, cleanupHeartbeat: { status: "stale" } },
  ]) {
    assert.equal(releaseTravelHealthMatches(travel, "atlas-v1"), false);
  }
  assert.equal(releaseTravelHealthMatches(currentAtlas, "disabled"), false);
  assert.equal(releaseTravelHealthMatches(currentAtlas, "experimental"), false);
});

test("production checkpoint embeds the healthy Travel release guard", () => {
  const source = readFileSync(
    new URL("../scripts/publication-bootstrap-snippet.mjs", import.meta.url),
    "utf8",
  );
  assert.match(source, /health\.status !== "healthy"/u);
  assert.match(source, /releaseTravelHealthMatches\(travel,/u);
  assert.match(source, /trip count, or cleanup state/u);
});

test("release evidence derives and binds the GitHub upstream repository", () => {
  assert.equal(
    githubRepositoryFromRemoteUrl(
      "https://github.com/ash0ts/anish-shah-work-in-public.git",
    ),
    "ash0ts/anish-shah-work-in-public",
  );
  assert.equal(
    githubRepositoryFromRemoteUrl(
      "git@github.com:ash0ts/anish-shah-work-in-public.git",
    ),
    "ash0ts/anish-shah-work-in-public",
  );
  assert.throws(
    () => githubRepositoryFromRemoteUrl("https://example.com/fork/repo.git"),
    /supported GitHub remote/,
  );
});

test("publication compatibility and zero-traffic bootstrap are explicit", () => {
  const releaseContentVersion = "a".repeat(16);
  const ready = publicationCheckpointForPlan({
    hash: "b".repeat(64),
    contentVersion: releaseContentVersion,
    kvPointerMatches: true,
    releaseContentVersion,
    bootstrapPlanned: false,
    previousVersion: "old-version",
  });
  assert.equal(ready.status, "compatible");

  assert.throws(
    () =>
      publicationCheckpointForPlan({
        hash: "none",
        contentVersion: "none",
        kvPointerMatches: false,
        releaseContentVersion,
        bootstrapPlanned: false,
        previousVersion: "old-version",
      }),
    /zero-traffic pre-deploy bootstrap/,
  );
  const bootstrap = publicationCheckpointForPlan({
    hash: "none",
    contentVersion: "none",
    kvPointerMatches: false,
    releaseContentVersion,
    bootstrapPlanned: true,
    previousVersion: "old-version",
  });
  assert.equal(bootstrap.status, "predeploy_bootstrap_required");
  assert.throws(
    () =>
      publicationCheckpointForPlan({
        hash: "none",
        contentVersion: "none",
        kvPointerMatches: false,
        releaseContentVersion,
        bootstrapPlanned: true,
        previousVersion: null,
      }),
    /requires an existing Worker version/,
  );
});

test("remote release marker binds staged SHA to the current publication", () => {
  const head = "a".repeat(40);
  const contentVersion = "b".repeat(16);
  const releaseVersion = "2.0.0-rc.1";
  const contentHash = "c".repeat(64);
  const checkedAt = "2026-08-03T12:00:00.000Z";
  const marker = parseRemoteReleaseMarker(
    JSON.stringify([
      {
        results: [
          {
            status: "ready",
            detailsJson: JSON.stringify({
              releaseSha: head,
              releaseVersion,
              contentVersion,
              contentHash,
              verifiedAt: checkedAt,
            }),
            checkedAt,
            currentContentHash: contentHash,
            currentContentVersion: contentVersion,
          },
        ],
      },
    ]),
  );
  assert.doesNotThrow(() =>
    assertReleaseMarker(marker, {
      head,
      releaseVersion,
      contentVersion,
      preparedAt: "2026-08-03T11:59:00.000Z",
    }),
  );
  assert.throws(
    () =>
      assertReleaseMarker(
        { ...marker, currentContentHash: "d".repeat(64) },
        {
          head,
          releaseVersion,
          contentVersion,
          preparedAt: "2026-08-03T11:59:00.000Z",
        },
      ),
    /missing, stale, or does not match/,
  );
  assert.throws(
    () =>
      assertReleaseMarker(marker, {
        head,
        releaseVersion,
        contentVersion,
        preparedAt: "2026-08-03T12:01:00.000Z",
      }),
    /missing, stale, or does not match/,
  );
});

test("final release evidence requires the exact version at 100 percent", () => {
  const version = "dc8dcd28-271b-4367-9840-6c244f84cb40";
  assert.deepEqual(
    assertProductionDeployment(
      JSON.stringify({
        id: "deployment_123456",
        versions: [{ version_id: version, percentage: 100 }],
      }),
      version,
    ),
    {
      deploymentId: "deployment_123456",
      versionId: version,
      percentage: 100,
    },
  );
  assert.throws(
    () =>
      assertProductionDeployment(
        JSON.stringify({
          versions: [
            { version_id: version, percentage: 99 },
            { version_id: "other-version", percentage: 1 },
          ],
        }),
        version,
      ),
    /100% production traffic/,
  );
});
