import assert from "node:assert/strict";
import test from "node:test";
import { tsImport } from "tsx/esm/api";

const { collectSiteMeasurement } = await tsImport("../worker/site-measurement.ts", import.meta.url);
const { securedResponse } = await tsImport("../worker/security-headers.ts", import.meta.url);
const { authenticateRequest, isProtectedOwnerPath } = await tsImport("../worker/access.ts", import.meta.url);
const { measurementPage, measurementEntrySource, parseSiteMeasurement } = await tsImport("../lib/site-measurement.ts", import.meta.url);
const origin = "https://anish-shah-is.online";
const endpoint = `${origin}/api/site-measurement`;
const entry = { event: "entry", group: "project", source: "github" };

test("the production pause switch is not reachable as an anonymous visitor", async () => {
  const pathname = "/api/studio/site-measurement";
  assert.equal(isProtectedOwnerPath(pathname), true);
  const request = new Request(origin + pathname, {
    method: "PUT", headers: { origin, "content-type": "application/json" },
    body: '{"enabled":true}',
  });
  const access = await authenticateRequest(request, { AUTH_MODE: "cloudflare_access" }, {
    pathname, directProduction: true, sitesRuntime: false, deploymentTier: "production",
  });
  assert.equal(access.status, "denied");
  assert.equal(request.bodyUsed, false);
});

function fixture(options = {}) {
  const points = [];
  const saltedKeys = [];
  let enabled = true;
  const env = {
    DEPLOYMENT_TIER: "production", NODE_ENV: "production", SITE_URL: origin,
    RATE_LIMIT_SALT: "example-measurement-rate-limit-key",
    SITE_MEASUREMENT_RATE_LIMITER: { async limit({ key }) {
      saltedKeys.push(key);
      return { success: !options.limit };
    } },
    DB: { prepare: () => ({ bind: () => ({ first: async () => ({ value_json: JSON.stringify({ enabled }) }) }) }) },
    SITE_MEASUREMENT: { writeDataPoint(point) { points.push(point); } },
    ...options.env,
  };
  function send(body = entry, { headers = {}, url = endpoint, method = "POST" } = {}) {
    return collectSiteMeasurement(new Request(url, {
      method,
      headers: { origin, "sec-fetch-site": "same-origin", "content-type": "application/json", "cf-connecting-ip": "203.0.113.2", ...headers },
      ...(method === "POST" ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}),
    }), env);
  }
  return { points, saltedKeys, send, pause: () => { enabled = false; } };
}

test("site measurement accepts only bounded first-party enum data and numeric buckets", async () => {
  const { points, saltedKeys, send, pause } = fixture();
  assert.equal((await send()).status, 204);
  assert.equal((await send({ event: "lcp", group: "home", value: 2494 })).status, 204);
  assert.deepEqual(points, [
    { blobs: ["entry", "project", "github"], doubles: [1], indexes: ["project:entry"] },
    { blobs: ["lcp", "home", ""], doubles: [2500], indexes: ["home:lcp"] },
  ]);
  assert(saltedKeys.every((key) => /^site-measurement:[a-f0-9]{32}$/u.test(key)));
  pause();
  assert.equal((await send()).status, 204);
  assert.equal(points.length, 2);
});

test("site measurement refuses private payloads, third-party requests, unknown fields, and excessive traffic", async () => {
  const { points, send } = fixture();
  for (const headers of [{ origin: "https://untrusted.example" }, { "sec-fetch-site": "same-site" }, { cookie: "owner=fixture" }, { referer: `${origin}/studio` }, { authorization: "test" }]) {
    assert.equal((await send(entry, { headers })).status, 403);
  }
  assert.equal((await send(entry, { headers: { "sec-gpc": "1" } })).status, 204);
  assert.equal((await send(entry, { headers: { "content-type": "text/plain" } })).status, 415);
  assert.equal((await send(entry, { headers: { "content-length": "513" } })).status, 413);
  assert.equal((await send("x".repeat(513))).status, 413);
  for (const body of [
    { ...entry, url: "/studio" },
    { ...entry, source: "https://example.com/?q=private" },
    { ...entry, group: "studio" },
    { event: "bad", group: "home" },
    { event: "artifact_click", group: "home" },
    { event: "room_ready", group: "play", value: 1000 },
    { event: "inp", group: "work", value: -1 },
    { event: "cls", group: "work", value: 6 },
    { event: "project_open", group: "project", source: "github" },
  ]) assert.equal((await send(body)).status, 400);
  assert.equal((await send(entry, { method: "GET" })).status, 405);
  assert.equal((await send(entry, { url: endpoint + "?q=fixture" })).status, 404);
  assert.equal((await send(entry, { url: endpoint + "/" })).status, 404);
  assert.equal((await fixture({ env: { DEPLOYMENT_TIER: "preview" } }).send()).status, 404);
  assert.equal((await fixture({ env: { DB: undefined, SITE_MEASUREMENT: undefined } }).send()).status, 204);
  const throttled = await fixture({ limit: true }).send();
  assert.equal(throttled.status, 429);
  assert.equal(throttled.headers.get("retry-after"), "60");
  assert.deepEqual(points, []);
});

test("source-only allowlist never measures Work filters, private paths, or other tags", () => {
  for (const pathname of ["/card", "/card/anish-shah.vcf", "/studio", "/api/site-measurement", "/callback", "/signin-with-chatgpt", "/simulation"]) {
    assert.equal(measurementPage(pathname, ""), null, pathname);
  }
  for (const search of ["?q=fixture", "?bucket=talks-programs", "?utm_source=github&utm_medium=link", "?utm_source=github&utm_source=bing", "?utm_source=unknown", "?utm_source=%67ithub"]) {
    assert.equal(measurementPage("/work", search), null, search);
  }
  assert.equal(measurementPage("/about", "?utm_source=linkedin"), "about");
  assert.equal(measurementEntrySource("?utm_source=linkedin", "https://example.com/?q=fixture"), "linkedin");
  assert.equal(measurementEntrySource("", "https://chatgpt.com/path?fixture"), "ai");
  assert.equal(measurementEntrySource("", "https://google.com.example/path"), "other");
  assert.equal(measurementEntrySource("", ""), "unknown");
  assert.equal(parseSiteMeasurement({ event: "inp", group: "home", value: Infinity }), null);
});

test("HTML forbids transformations and preserves the private cache boundary", () => {
  const html = () => new Response("<html></html>", { headers: { "content-type": "text/html; charset=utf-8" } });
  const page = (path, tier = "production") => securedResponse(html(), new Request(origin + path), "fixture", false, path, tier);
  for (const path of ["/studio", "/play", "/api/fixture"]) {
    assert.equal(page(path).headers.get("cache-control"), "private, no-store, no-transform");
  }
  assert.equal(page("/").headers.get("cache-control"), "no-transform");
  assert.equal(page("/", "preview").headers.get("cache-control"), "private, no-store, no-transform");
});

test("a browser checks for the current page on every visit", () => {
  // A saved page names files that the next release removes. Safari kept showing
  // such pages for a day when this header allowed stale-while-revalidate.
  for (const path of ["/", "/about", "/work", "/work/wandb-mcp-server", "/sources", "/privacy", "/card"]) {
    const request = new Request(origin + path, { headers: { accept: "text/html,application/xhtml+xml" } });
    const response = new Response("<html></html>", { headers: { "content-type": "text/html; charset=utf-8" } });
    assert.equal(
      securedResponse(response, request, "fixture", false, path, "production").headers.get("cache-control"),
      "private, no-cache, no-transform",
      path,
    );
  }
});
