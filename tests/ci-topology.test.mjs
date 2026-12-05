import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmod,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";
import {
  classifyCiChanges,
  pathsFromPullRequestFiles,
} from "../scripts/lib/ci-change-classifier.mjs";

const text = (relative) =>
  readFile(new URL(`../${relative}`, import.meta.url), "utf8");

test("CI classifier selects bounded validation and browser lanes", () => {
  const docs = classifyCiChanges(["docs/testing.md"]);
  assert.equal(docs.lane, "docs");
  assert.equal(docs.requiresBuild, false);
  assert.deepEqual(docs.browserScopes, []);

  const copy = classifyCiChanges(["content/copy/pages/home.md"]);
  assert.equal(copy.lane, "copy");
  assert.equal(copy.requiresBuild, false);
  assert.deepEqual(copy.browserScopes, []);

  const connector = classifyCiChanges([
    "app/api/connectors/discogs/route.ts",
    "tests/content-discogs-connector.test.mjs",
  ]);
  assert.equal(connector.lane, "backend");
  assert.equal(connector.requiresBuild, false);
  assert.equal(connector.requiresCodeql, true);
  assert.deepEqual(connector.browserScopes, []);

  const ui = classifyCiChanges(["components/WorkFilters.tsx"]);
  assert.equal(ui.lane, "ui");
  assert.equal(ui.requiresBuild, true);
  assert.deepEqual(ui.browserScopes, ["public"]);

  const room = classifyCiChanges(["components/play/room-3d/Room.tsx"]);
  assert.equal(room.lane, "room");
  assert.deepEqual(room.browserScopes, ["public", "room-smoke"]);

  const simulation = classifyCiChanges([
    "components/simulation/SimulationCampaign.tsx",
  ]);
  assert.equal(simulation.lane, "simulation");
  assert.deepEqual(simulation.browserScopes, ["simulation"]);

  const travel = classifyCiChanges(["lib/server/travel/publication.ts"]);
  assert.equal(travel.lane, "travel");
  assert.deepEqual(travel.browserScopes, ["travel"]);

  assert.equal(classifyCiChanges(["app/play/travel/page.tsx"]).lane, "travel");
  assert.equal(classifyCiChanges(["app/simulation/page.tsx"]).lane, "simulation");
  assert.equal(
    classifyCiChanges(["components/play/room-3d/Room.tsx"]).lane,
    "room",
  );
  assert.equal(
    classifyCiChanges([
      "app/play/travel/page.tsx",
      "app/api/connectors/steam/route.ts",
    ]).lane,
    "full",
  );
  assert.equal(
    classifyCiChanges([
      "app/play/travel/page.tsx",
      "components/SiteHeader.tsx",
    ]).lane,
    "full",
  );

  const full = classifyCiChanges(["package-lock.json"]);
  assert.equal(full.lane, "full");
  assert.equal(full.requiresBuild, true);
  assert.deepEqual(full.browserScopes, []);

  assert.equal(classifyCiChanges(["releases/README.md"]).lane, "docs");
  assert.equal(
    classifyCiChanges(["releases/2026-08-05-example.json"]).lane,
    "full",
  );
  for (const pathname of [
    "worker/index.ts",
    "lib/server/cloudflare-access.ts",
    "lib/server/request-security.ts",
    "app/chatgpt-auth.ts",
    "app/api/connectors/spotify/oauth/callback/route.ts",
    "app/api/studio/publication/route.ts",
  ]) {
    const security = classifyCiChanges([pathname]);
    assert.equal(security.lane, "full", pathname);
    assert.equal(security.requiresBuild, true, pathname);
    assert.equal(security.requiresCodeql, true, pathname);
  }

  for (const plan of [docs, copy, connector, ui, room, simulation, travel, full]) {
    assert.ok(plan.browserScopes.length <= 2);
  }
  assert.throws(
    () => classifyCiChanges(["../private.env"]),
    /repository-relative/u,
  );

  assert.deepEqual(
    pathsFromPullRequestFiles([
      {
        filename: "docs/new-name.md",
        previous_filename: "docs/old-name.md",
        status: "renamed",
      },
    ]),
    ["docs/new-name.md", "docs/old-name.md"],
  );
  assert.throws(
    () => pathsFromPullRequestFiles([{ filename: "docs/new.md", status: "renamed" }]),
    /previous_filename/u,
  );
});

test("ordinary pull requests use one stable path-classified PR Gate", async () => {
  const [
    gate,
    validate,
    browser,
    gitleaks,
    codeql,
    packageSource,
    pullRequest,
  ] = await Promise.all([
    text(".github/workflows/pr-gate.yml"),
    text(".github/workflows/ci.yml"),
    text(".github/workflows/browser-quality.yml"),
    text(".github/workflows/gitleaks.yml"),
    text(".github/workflows/codeql.yml"),
    text("package.json"),
    text(".github/pull_request_template.md"),
  ]);
  assert.match(gate, /^name: PR Gate$/mu);
  assert.match(gate, /name: Check out trusted base-branch tooling/u);
  assert.match(gate, /ref: \$\{\{ github\.event\.pull_request\.base\.sha \}\}/u);
  assert.match(gate, /--changes-file "\$\{RUNNER_TEMP\}\/pr-files\.json"/u);
  assert.match(gate, /Validate candidate docs with trusted base-branch tooling/u);
  assert.match(gate, /check-docs\.mjs --root/u);
  assert.doesNotMatch(gate, /^  docs:/mu);
  assert.match(gate, /node scripts\/ci\/classify-changes\.mjs/u);
  assert.match(gate, /^  pr_gate:\n    name: PR Gate$/mu);
  assert.match(gate, /name: Upload the one immutable PR build/u);
  assert.match(gate, /npm run deployable:attest:write/u);
  assert.match(gate, /name: targeted browser coverage/u);
  assert.match(gate, /node scripts\/ci\/run-browser-scopes\.mjs/u);
  assert.match(gate, /separate trusted copy-preview/u);
  assert.doesNotMatch(
    gate,
    /requires_build == 'true' \|\|\s+contains\(github\.event\.pull_request\.labels/u,
  );
  assert.ok(
    (gate.match(/needs\.classify\.outputs\.lane == 'backend'/gu) ?? []).length >= 3,
  );
  assert.match(gate, /full\)\s+npm run validate/u);
  const scripts = JSON.parse(packageSource).scripts;
  assert.match(scripts.validate, /npm --ignore-scripts run security:audit/u);
  assert.match(scripts.test, /npm --ignore-scripts run build/u);
  assert.match(scripts.test, /npm --ignore-scripts run checks:artifact/u);
  assert.equal(scripts["checks:artifact"], "node scripts/check-artifact.mjs");
  assert.doesNotMatch(pullRequest, /npm run db:local:migrate/u);
  assert.doesNotMatch(pullRequest, /^- \[ \].*Migration/imu);
  assert.doesNotMatch(validate, /pull_request:/u);
  assert.doesNotMatch(browser, /pull_request:/u);
  assert.match(gitleaks, /pull_request:/u);
  assert.match(codeql, /pull_request:\n    paths:/u);
  assert.doesNotMatch(codeql, /- "tests\/\*\*"/u);
  assert.match(codeql, /tests\/ci-topology\.test\.mjs/u);
  assert.match(codeql, /tests\/backend-security\.test\.mjs/u);
  assert.match(codeql, /tests\/content-discogs-oauth\.test\.mjs/u);
  assert.match(
    codeql,
    /if: github\.event_name != 'workflow_dispatch' \|\| inputs\.runner_target != 'owner-amd64'/u,
  );
  assert.doesNotMatch(codeql, /if: env\.ANISH_RELEASE_RUNNER != '1'/u);
  assert.match(codeql, /Verify the CodeQL runtime/u);
  for (const workflow of [validate, gitleaks, codeql]) {
    assert.match(workflow, /push:\n    branches: \[main\]/u);
    assert.doesNotMatch(workflow, /push:\n    branches: \[[^\]]*release/u);
  }
  for (const workflow of [gate, validate, browser, gitleaks, codeql]) {
    assert.match(workflow, /cancel-in-progress: true/u);
  }
});

test("repository setup reuses the exact baked release-runner toolchain", async () => {
  const [action, dockerfile] = await Promise.all([
    text(".github/actions/setup-repository/action.yml"),
    text(".github/runner/Dockerfile"),
  ]);
  assert.match(dockerfile, /ANISH_RELEASE_RUNNER=1/u);
  assert.match(action, /if: env\.ANISH_RELEASE_RUNNER != '1'/u);
  assert.match(action, /if: env\.ANISH_RELEASE_RUNNER == '1'/u);
  assert.match(action, /test "\$\(node --version\)" = "\$expected_node"/u);
  assert.match(action, /test "\$\(npm --version\)" = "\$expected_npm"/u);
  assert.match(action, /if \[ "\$\(npm --version\)" != "\$npm_version" \]/u);
  assert.match(action, /npm ci --ignore-scripts/u);
});

test("targeted PR lanes generate copy before checking a clean checkout", async () => {
  const gate = await text(".github/workflows/pr-gate.yml");
  const program = gate.split("      - name: Run the path-selected checks\n")[1]
    ?.split("        run: |\n")[1]?.split("      - name:")[0];
  assert.ok(program, "The targeted lane must declare its validation commands.");
  for (const lane of ["copy", "backend", "ui", "room", "simulation", "travel", "full"]) {
    const result = spawnSync("bash", ["-c", `npm() { printf '%s\\n' "$*"; }\nnode() { :; }\n${program}`], {
      encoding: "utf8",
      env: { ...process.env, CI_LANE: lane },
    });
    assert.equal(result.status, 0, result.stderr);
    const commands = result.stdout.trim().split("\n");
    if (lane === "full") {
      assert.deepEqual(commands, ["run validate"]);
    } else {
      assert.equal(commands[0], "run copy:generate", lane);
      assert.ok(commands.indexOf("run copy:check") > 0, lane);
    }
  }
});

test("release browser evidence reuses the exact Validate artifact", async () => {
  const [validate, browser, soak, runner, playwrightConfig, webkitConfig, schedule] = await Promise.all([
    text(".github/workflows/ci.yml"),
    text(".github/workflows/browser-quality.yml"),
    text(".github/workflows/browser-stability.yml"),
    text("scripts/run-browser-quality.mjs"),
    text("playwright.config.mjs"),
    import(new URL("../playwright.spotify-webkit.config.mjs", import.meta.url)).then(
      ({ default: configuration }) => configuration,
    ),
    text("scripts/lib/release-browser-schedule.mjs"),
  ]);
  assert.match(validate, /name: validated-dist-\$\{\{ env\.VALIDATE_SOURCE_SHA \}\}/u);
  assert.match(validate, /npm run deployable:attest:write/u);
  assert.match(browser, /validate_run_id:/u);
  assert.match(browser, /\.github\/workflows\/ci\.yml/u);
  assert.match(browser, /curl --fail --silent --show-error --location/u);
  assert.match(soak, /curl --fail --silent --show-error --location/u);
  assert.match(browser, /https:\/\/api\.github\.com\/repos\/\$\{GITHUB_REPOSITORY\}\/actions\/runs\/\$\{VALIDATE_RUN_ID\}/u);
  assert.match(soak, /https:\/\/api\.github\.com\/repos\/\$\{GITHUB_REPOSITORY\}\/actions\/runs\/\$\{VALIDATE_RUN_ID\}/u);
  assert.doesNotMatch(`${browser}\n${soak}`, /\bgh api\b/u);
  assert.match(browser, /name: validated-dist-\$\{\{ env\.BROWSER_SOURCE_SHA \}\}/u);
  assert.match(browser, /npm run deployable:attest/u);
  assert.doesNotMatch(browser, /npm run build/u);
  assert.match(browser, /playwright install --with-deps chromium webkit/u);
  assert.match(browser, /npm run browser:release:existing/u);
  assert.match(browser, /timeout-minutes: 20/u);
  assert.match(browser, /\|\| '\["ubuntu-24\.04-arm"\]'/u);
  assert.match(browser, /fromJSON\(inputs.runner_target == 'owner-arm64' && '\["complete"\]' \|\| '\["pages","interaction"\]'\)/u);
  assert.match(browser, /max-parallel: 2/u);
  assert.match(browser, /test "\$GITHUB_SHA" = "\$REQUESTED_SHA"/u);
  assert.match(browser, /BROWSER_VALIDATE_RUN_ID: \$\{\{ inputs\.validate_run_id \}\}/u);
  assert.match(browser, /name: browser-evidence-\$\{\{ env\.BROWSER_SOURCE_SHA \}\}-\$\{\{ matrix\.lane \}\}/u);
  assert.doesNotMatch(browser, /ubuntu-latest/u);
  assert.doesNotMatch(browser, /Capture room review evidence/u);
  assert.match(schedule, /playwright\.spotify-webkit\.config\.mjs/u);
  assert.match(schedule, /Spotify rank navigation and consent remain keyboard-first/u);
  assert.match(runner, /--retries=0/u);
  assert.match(runner, /--max-failures=1/u);
  assert.match(runner, /releaseBrowserSchedule\(browserCoverage, lane\)/u);
  assert.doesNotMatch(schedule, /segment: "release-simulation-fallbacks"/u);
  assert.match(schedule, /if \(scopes.includes\("simulation"\)\)/u);
  assert.match(schedule, /simulationExperienceMode: "campaign-v1"/u);
  assert.match(runner, /BROWSER_SIMULATION_EXPERIENCE_MODE/u);
  assert.match(runner, /spawnSync\("ps", \["-axo", "pid=,ppid=,pgid="\]/u);
  assert.match(runner, /process\.kill\(-groupId, name\)/u);
  assert.match(runner, /detached: usesProcessGroups/u);
  assert.match(schedule, /CHROMIUM_TIMEOUT_MS = 525_000/u);
  assert.match(schedule, /label: "WebKit Spotify coverage"/u);
  assert.match(schedule, /label: "Lighthouse coverage"/u);
  assert.match(schedule, /timeoutMs: 3 \* 60_000/u);
  assert.match(playwrightConfig, /const inspectorPort = port \+ 5_000/u);
  assert.match(playwrightConfig, /BROWSER_SIMULATION_EXPERIENCE_MODE/u);
  assert.match(playwrightConfig, /"disabled", "coming-soon", "campaign-v1"/u);
  assert.match(playwrightConfig, /--inspector-port \$\{inspectorPort\}/u);
  assert.equal(
    webkitConfig.use.launchOptions,
    undefined,
    "WebKit must not inherit Chromium-only launch flags",
  );
  for (const workflow of [validate, browser, soak]) {
    assert.match(workflow, /fetch-depth: 0/u);
    assert.match(
      workflow,
      /test "\$EXPECTED_SHA" = "\$trusted_ref"/u,
    );
    assert.doesNotMatch(workflow, /git merge-base --is-ancestor/u);
  }
  assert.match(soak, /Verify the producing Validate workflow/u);
  assert.match(soak, /\.github\/workflows\/ci\.yml/u);
  assert.match(soak, /\.head_sha/u);
  assert.match(soak, /\.conclusion/u);
  assert.match(soak, /workflow_dispatch\|push/u);
  assert.match(soak, /worker: \[1, 2\]/u);
  assert.match(soak, /max-parallel: 2/u);
  assert.match(soak, /BROWSER_SOAK_LOOPS: "1"/u);
  assert.match(soak, /Capture non-blocking visual review evidence/u);
  assert.doesNotMatch(soak, /npm run build/u);
  assert.doesNotMatch(soak, /runs-on: ubuntu-latest/u);
});

test("Room PRs check Play startup on release hardware before the larger affected browser suite", async () => {
  const workflow = await text(".github/workflows/pr-gate.yml");
  const browser = workflow.slice(workflow.indexOf("  browser:"), workflow.indexOf("  pr_gate:"));
  assert.match(browser, /runs-on: .*room-smoke.*ubuntu-24\.04-arm/u);
  assert.match(browser, /name: Download the validated PR build/u);
  assert.match(browser, /if: contains\(needs\.classify\.outputs\.browser_scopes, '"room-smoke"'\)/u);
  assert.match(browser, /LIGHTHOUSE_ROUTES: '\["\/play"\]'/u);
  assert.ok(browser.indexOf("node scripts/run-lighthouse-quality.mjs") > browser.indexOf("npm run deployable:attest"));
  assert.ok(browser.indexOf("node scripts/run-lighthouse-quality.mjs") < browser.indexOf("node scripts/ci/run-browser-scopes.mjs"));
  assert.doesNotMatch(browser, /continue-on-error|npm run build/u);
});

test("code previews are opt-in and janitor work is weekly and dependency-free", async () => {
  const [deploy, cleanup, copyValidation, copyPreview] = await Promise.all([
    text(".github/workflows/preview-deploy.yml"),
    text(".github/workflows/preview-cleanup.yml"),
    text(".github/workflows/copy-only-validate.yml"),
    text(".github/workflows/copy-preview-deploy.yml"),
  ]);
  assert.match(deploy, /workflows: \[PR Gate\]/u);
  assert.match(deploy, /index\("preview"\) != null/u);
  assert.match(deploy, /preview_requested == 'true'/u);
  assert.match(deploy, /name: pr-build-\$\{\{ github\.event\.workflow_run\.head_sha \}\}/u);
  assert.match(cleanup, /cron: "41 6 \* \* 1"/u);
  assert.match(cleanup, /types: \[closed, unlabeled\]/u);
  assert.match(cleanup, /github\.event\.label\.name == 'preview'/u);
  assert.doesNotMatch(cleanup, /setup-repository/u);
  assert.match(cleanup, /node scripts\/preview-cleanup\.mjs janitor --apply/u);
  assert.match(copyValidation, /paths:\n\s+- "content\/copy\/\*\*"/u);
  assert.match(copyPreview, /npm run test:rendered/u);
  assert.match(copyPreview, /name: Capture affected routes/u);
  assert.match(copyPreview, /name: Upload copy screenshots/u);
});

test("preview cleanup accepts supported Node versions without a shell version-prefix bug", async () => {
  const cleanup = await text(".github/workflows/preview-cleanup.yml");
  const program = cleanup.match(/node --eval '([^']+)'/u)?.[1];
  assert.ok(program, "Cleanup must check its dependency-free Node runtime.");
  for (const [version, expected] of [["18.20.0", 1], ["20.19.0", 0], ["24.18.0", 0], ["26.0.0", 0]]) {
    let result;
    runInNewContext(program, {
      process: { versions: { node: version }, exit: (code) => { result = code; } },
    });
    assert.equal(result, expected, version);
  }
});

test("disposable runner images pin and verify every downloaded runtime", async () => {
  const [dockerfile, build, run, entrypoint, hook] = await Promise.all([
    text(".github/runner/Dockerfile"),
    text("scripts/runner/build-image.sh"),
    text("scripts/runner/run-ephemeral.sh"),
    text("scripts/runner/entrypoint.sh"),
    text("scripts/runner/job-started-hook.sh"),
  ]);
  assert.match(build, /ubuntu@sha256:[a-f0-9]{64}/u);
  assert.match(build, /node_sha=[a-f0-9]{64}/u);
  assert.match(build, /runner_sha=[a-f0-9]{64}/u);
  assert.match(build, /mktemp -d/u);
  assert.match(build, /context\/Dockerfile/u);
  assert.match(build, /context\/entrypoint\.sh/u);
  assert.match(build, /context\/job-started-hook\.sh/u);
  assert.match(build, /arguments\+=\("\$context"\)/u);
  assert.doesNotMatch(build, /arguments\+=\("\$root"\)/u);
  assert.match(dockerfile, /COPY --chown=runner:runner entrypoint\.sh/u);
  assert.match(dockerfile, /COPY --chown=runner:runner job-started-hook\.sh/u);
  assert.doesNotMatch(dockerfile, /COPY .*scripts\/runner/u);
  assert.match(dockerfile, /NODE_VERSION=24\.18\.0/u);
  assert.match(dockerfile, /NPM_VERSION=11\.6\.2/u);
  assert.match(dockerfile, /PLAYWRIGHT_VERSION=1\.62\.1/u);
  assert.match(dockerfile, /playwright install --with-deps chromium webkit/u);
  assert.match(build, /install_browsers=1/u);
  assert.match(build, /install_browsers=0/u);
  assert.match(build, /INSTALL_BROWSERS=\$install_browsers/u);
  assert.match(dockerfile, /RUNNER_VERSION=2\.338\.2/u);
  assert.match(build, /runner_sha=670adb2f268fe21dcbb58b3db0e0aa9d5b3bddfe2c651481336e561ff86de945/u);
  assert.match(build, /runner_sha=baebf204307bac6193480852732f0aba2ae97b6c5597c244f4d5558390147c40/u);
  assert.equal((dockerfile.match(/sha256sum --check --strict/gu) ?? []).length, 2);
  assert.match(entrypoint, /--ephemeral/u);
  assert.match(entrypoint, /--disableupdate/u);
  assert.match(entrypoint, /runner_uid="\$\(id -u\)"/u);
  assert.match(entrypoint, /test "\$runner_uid" != "0"/u);
  assert.match(entrypoint, /getent passwd "\$runner_uid"/u);
  assert.match(entrypoint, /\[\[ "\$runner_home" = \/\* \]\]/u);
  assert.match(entrypoint, /test "\$runner_home" != "\/"/u);
  assert.match(entrypoint, /test "\$HOME" = "\$runner_home"/u);
  assert.match(entrypoint, /test ! -L "\$runner_home"/u);
  assert.match(entrypoint, /test -O "\$runner_home"/u);
  assert.match(entrypoint, /runner_work="\$\{runner_home%\/\}\/_work"/u);
  assert.match(entrypoint, /test ! -L "\$runner_work"/u);
  assert.match(entrypoint, /test -O "\$runner_work"/u);
  assert.match(entrypoint, /mkdir -m 0700 "\$runner_work"/u);
  assert.match(entrypoint, /--work "\$runner_work"/u);
  assert.doesNotMatch(entrypoint, /\/home\/[^/\s]+\//u);
  assert.match(entrypoint, /--no-default-labels/u);
  assert.match(entrypoint, /self-hosted,linux,\$\{architecture_label\},\$\{label\}/u);
  assert.match(entrypoint, /RUNNER_INSTANCE_ID/u);
  assert.match(entrypoint, /ACTIONS_RUNNER_HOOK_JOB_STARTED/u);
  assert.match(entrypoint, /NODE_EXTRA_CA_CERTS="\$combined_ca"/u);
  assert.match(entrypoint, /GIT_SSL_CAINFO="\$combined_ca"/u);
  assert.match(entrypoint, /SSL_CERT_FILE="\$combined_ca"/u);
  assert.match(entrypoint, /\/tmp\/anish-release-ca\.pem/u);
  assert.match(hook, /GITHUB_EVENT_NAME:-\}" = "workflow_dispatch"/u);
  assert.match(hook, /refs\/heads\/\(main\|release/u);
  assert.match(hook, /test "\$requested_sha" = "\$GITHUB_SHA"/u);
  assert.match(dockerfile, /--mount=type=secret,id=corporate_ca/u);
  assert.match(dockerfile, /trap 'rm -f \/tmp\/anish-build-ca\.pem/u);
  assert.doesNotMatch(dockerfile, /update-ca-certificates|owner-corporate-ca\.crt/u);
  assert.ok(
    (dockerfile.match(/Acquire::https::CaInfo/gu) ?? []).length >= 3,
  );
  assert.match(run, /target=\/run\/anish-corporate-ca\/root\.crt,readonly/u);
  assert.doesNotMatch(run, /docker\.sock|--volume|^\s+-v(?:\s|$)/mu);
  assert.doesNotMatch(`${dockerfile}\n${run}`, /sudo|--privileged/u);
  assert.match(run, /--cap-drop ALL/u);
  assert.match(run, /--security-opt no-new-privileges/u);
  assert.doesNotMatch(run, /--init/u);
  assert.match(run, /--cpus 4/u);
  assert.match(run, /--memory 10g/u);
  assert.match(run, /--pids-limit 512/u);
  assert.match(run, /RUNNER_MAX_MINUTES:-75/u);
  assert.match(run, /\[\[ "\$instance_id" =~ \^instance-/u);
  assert.match(run, /\$\{label\}-\$\{instance_id\}-\$\{architecture\}/u);
  assert.match(run, /IFS= read -r token/u);
  assert.match(run, /Standard input must contain exactly one registration-token line/u);
  assert.match(run, /env -u RUNNER_REGISTRATION_TOKEN docker/u);
  assert.doesNotMatch(run, /token="\$\{RUNNER_REGISTRATION_TOKEN/u);
  assert.match(run, /max_minutes" -gt 120/u);
  assert.match(run, /sleep "\$\(\(max_minutes \* 60\)\)"/u);
  assert.match(run, /docker stop --time 15/u);
  assert.match(run, /status=124/u);
  assert.doesNotMatch(run, /--env RUNNER_REGISTRATION_TOKEN/u);
  assert.match(
    run,
    /printf '%s\\n' "\$token" \| env -u RUNNER_REGISTRATION_TOKEN docker/u,
  );
});

test("runner build sends Docker only the three allowlisted context files", async () => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "anish-runner-context-test-"));
  try {
    const fakeDocker = path.join(temporary, "docker");
    const capture = path.join(temporary, "capture.json");
    await writeFile(
      fakeDocker,
      `#!/usr/bin/env node
const { readdirSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const args = process.argv.slice(2);
const context = args.at(-1);
writeFileSync(process.env.RUNNER_CONTEXT_CAPTURE, JSON.stringify({
  args,
  context,
  files: readdirSync(context).sort(),
  dockerfile: readdirSync(context).includes("Dockerfile"),
  outsideRepository: !path.resolve(context).startsWith(path.resolve(process.cwd()) + path.sep),
}));
`,
      { mode: 0o755 },
    );
    await chmod(fakeDocker, 0o755);
    const result = spawnSync("bash", ["scripts/runner/build-image.sh", "arm64"], {
      cwd: new URL("..", import.meta.url),
      encoding: "utf8",
      env: {
        ...process.env,
        OWNER_CA_FILE: "",
        PATH: `${temporary}:${process.env.PATH}`,
        RUNNER_CONTEXT_CAPTURE: capture,
        TMPDIR: temporary,
      },
    });
    assert.equal(result.status, 0, result.stderr);
    const observed = JSON.parse(await readFile(capture, "utf8"));
    assert.deepEqual(observed.files, [
      "Dockerfile",
      "entrypoint.sh",
      "job-started-hook.sh",
    ]);
    assert.equal(observed.dockerfile, true);
    assert.equal(observed.outsideRepository, true);
    assert.match(observed.context, /anish-release-runner-context\./u);
  } finally {
    await rm(temporary, { force: true, recursive: true });
  }
});

test("runner launcher accepts exactly one stdin token and no exported token", () => {
  const environment = {
    ...process.env,
    RUNNER_INSTANCE_ID: "instance-0123456789ab",
    RUNNER_JIT_LABEL: "anish-release-0123456789ab",
  };
  const multiple = spawnSync(
    "bash",
    ["scripts/runner/run-ephemeral.sh", "arm64"],
    {
      cwd: new URL("..", import.meta.url),
      encoding: "utf8",
      env: environment,
      input: "one-token\nsecond-line",
    },
  );
  assert.equal(multiple.status, 64);
  assert.match(multiple.stderr, /exactly one registration-token line/u);

  const exported = spawnSync(
    "bash",
    ["scripts/runner/run-ephemeral.sh", "arm64"],
    {
      cwd: new URL("..", import.meta.url),
      encoding: "utf8",
      env: { ...environment, RUNNER_REGISTRATION_TOKEN: "not-accepted" },
      input: "one-token\n",
    },
  );
  assert.equal(exported.status, 64);
  assert.match(exported.stderr, /must not be exported/u);
});
