import { expect, test } from "@playwright/test";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { Miniflare, Log, LogLevel } from "miniflare";
import { fixtureRow } from "../fixtures/publication-records.mjs";

const root = path.resolve(import.meta.dirname, "../..");
const origin = "https://anish-shah-is.online";
const endpoint = "/api/site-measurement";
const preference = "site-measurement";
const pendingResponses = new Set();
let worker;
let points;

test.beforeAll(async () => {
  const serverRoot = path.join(root, "dist/server");
  const modules = [{ type: "ESModule", path: path.join(root, "tests/fixtures/publication-observation-worker.mjs") }];
  for (const file of await readdir(serverRoot, { recursive: true })) {
    if (/\.m?js$/u.test(file)) modules.push({ type: "ESModule", path: path.join(serverRoot, file) });
  }
  points = [];
  worker = new Miniflare({
    modulesRoot: root, modules, compatibilityDate: "2026-07-30", compatibilityFlags: ["nodejs_compat"],
    log: new Log(LogLevel.NONE),
    bindings: {
      NODE_ENV: "production", DEPLOYMENT_TIER: "production", PUBLIC_CONTENT_MODE: "d1_kv_required",
      SITE_URL: origin, PRODUCTION_SITE_URL: origin, RELEASE_VERSION: "2.6.1", RELEASE_SHA: "b".repeat(40),
      SIMULATION_EXPERIENCE_MODE: "disabled", SIMULATION_AI_MODE: "authored-only", TRAVEL_ATLAS_MODE: "disabled",
      RATE_LIMIT_SALT: "example-measurement-rate-limit-salt",
      FIXTURES: { public: fixtureRow() },
    },
    serviceBindings: {
      async MEASUREMENT_SINK(request) {
        points.push(await request.json());
        return new Response(null, { status: 204 });
      },
    },
    outboundService: () => new Response("External requests prohibited", { status: 599 }),
  });
});

test.afterAll(async () => { await worker?.dispose(); });
test.afterEach(async ({ page }) => { await removeFixture(page); });

async function removeFixture(page) {
  // Removing the page handler while parallel prefetches are settling can
  // pass a still-pending route to the context guard before its fulfill().
  // Drain each batch with both handlers installed, including any new assets.
  while (pendingResponses.size) await Promise.all(pendingResponses);
  await page.unrouteAll({ behavior: "wait" });
}

async function installFixture(context, page, baseURL) {
  const requests = [];
  const previewOrigin = new URL(baseURL).origin;
  await context.route("**/*", (route) =>
    new URL(route.request().url()).origin === previewOrigin
      ? route.continue()
      : route.abort(),
  );
  // Real browser request headers against the built Worker, but neither a DNS
  // connection to production nor a real Analytics Engine write is possible.
  async function serveFixture(route) {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (/^\/(?:assets\/|_next\/static\/|fonts\/|favicon\.)/u.test(url.pathname)) {
      return route.fulfill({ response: await route.fetch({ url: baseURL + url.pathname }) });
    }
    const headers = await request.allHeaders();
    if (url.pathname === endpoint) requests.push({ headers, body: request.postDataJSON() });
    const result = await worker.dispatchFetch(url.href, {
      method: request.method(),
      headers: { ...headers, "cf-connecting-ip": "203.0.113.14" },
      ...(request.postDataBuffer() ? { body: request.postDataBuffer() } : {}),
    });
    await route.fulfill({
      status: result.status,
      headers: Object.fromEntries(result.headers),
      body: Buffer.from(await result.arrayBuffer()),
    });
  }
  await page.route("**/*", async (route) => {
    const response = serveFixture(route);
    pendingResponses.add(response);
    try {
      await response;
    } finally {
      pendingResponses.delete(response);
    }
  });
  return requests;
}

test("opted-in public browser requests omit URLs, referrers and cookies and respect route transitions", async ({ context, page, baseURL }) => {
  const requests = await installFixture(context, page, baseURL);
  points.length = 0;
  await context.addCookies([{ name: "ownerfixture", value: "not-a-secret", url: origin }]);
  await page.goto(origin + "/privacy");
  const choice = page.locator("#site-measurement").getByRole("checkbox", { name: "Share site measurements" });
  await expect(choice).not.toBeChecked();
  expect(requests).toHaveLength(0);
  await choice.check();
  await expect(choice).toBeChecked();
  await page.goto(origin + "/work/wandb-mcp-server?utm_source=github", { referer: "https://example.invalid/?q=should-stay-in-browser" });
  await expect.poll(() => points.filter(({ blobs }) => blobs[0] === "entry")).toEqual([
    { blobs: ["entry", "project", "github"], doubles: [1], indexes: ["project:entry"] },
  ]);
  await expect.poll(() => points.some(({ blobs }) => blobs[0] === "project_open")).toBe(true);
  await page.locator("a[data-measure-artifact]").first().click();
  await expect.poll(() => points.some(({ blobs }) => blobs[0] === "artifact_click")).toBe(true);
  for (const { headers, body } of requests) {
    expect(headers.origin).toBe(origin);
    expect(headers).not.toHaveProperty("referer");
    expect(headers).not.toHaveProperty("cookie");
    expect(JSON.stringify(body)).not.toMatch(/should-stay|https:|utm_source|wandb-mcp-server/u);
  }

  await page.evaluate(() => {
    history.pushState({}, "", "/work?q=do-not-transmit");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const filteredCount = requests.length;
  await page.goto(origin + "/work?bucket=products-open-source");
  await expect(page.getByRole("heading", { name: "Software & tools", exact: true })).toBeVisible();
  await page.goto(origin + "/studio");
  expect(requests.slice(filteredCount)).toHaveLength(0);

  await page.goto(origin + "/privacy");
  await choice.uncheck();
  await expect(choice).not.toBeChecked();
  const optedOutCount = requests.length;
  await page.goto(origin + "/work/wandb-mcp-server");
  await page.locator("a[data-measure-artifact]").first().click();
  expect(requests.slice(optedOutCount)).toHaveLength(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), preference)).toBeNull();
});

test("Global Privacy Control overrides a stored yes and synthetic previews contain no collector", async ({ context, page, baseURL }) => {
  const requests = await installFixture(context, page, baseURL);
  await page.addInitScript((key) => {
    localStorage.setItem(key, "on");
    Object.defineProperty(navigator, "globalPrivacyControl", { value: true });
  }, preference);
  await page.goto(origin + "/privacy");
  await expect(page.locator("#site-measurement").getByRole("checkbox", { name: "Measurements off (privacy signal)" })).toBeDisabled();
  expect(requests).toHaveLength(0);
  await removeFixture(page);
  const preview = await page.goto(baseURL + "/privacy");
  expect(preview.headers()["cache-control"]).toContain("no-transform");
  await expect(page.locator("[data-public-measurement]")).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: "Share site measurements" })).toHaveCount(0);
});
