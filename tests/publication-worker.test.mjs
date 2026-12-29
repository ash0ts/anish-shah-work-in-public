import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { Miniflare, Log, LogLevel } from "miniflare";
import { fixtureRow } from "./fixtures/publication-records.mjs";
import Ajv from "ajv";
import schema from "../docs/architecture/portfolio-context-v1.schema.json" with { type: "json" };

const root = path.resolve(import.meta.dirname, "..");
const origin = "https://anish-shah-is.online";


test("the built Worker shares availability, metadata, and SSR publication work without cross-request reuse", { timeout: 30_000 }, async () => {
  const serverRoot = path.join(root, "dist/server");
  const modules = [{ type: "ESModule", path: path.join(root, "tests/fixtures/publication-observation-worker.mjs") }];
  for (const file of await readdir(serverRoot, { recursive: true })) {
    if (file.endsWith(".js") || file.endsWith(".mjs")) modules.push({ type: "ESModule", path: path.join(serverRoot, file) });
  }
  const fixture = fixtureRow();
  let outboundRequests = 0;
  const worker = new Miniflare({
    modulesRoot: root, modules, compatibilityDate: "2026-07-30", compatibilityFlags: ["nodejs_compat"],
    log: new Log(LogLevel.NONE),
    bindings: {
      NODE_ENV: "production", DEPLOYMENT_TIER: "production", PUBLIC_CONTENT_MODE: "d1_kv_required",
      SITE_URL: origin, PRODUCTION_SITE_URL: origin, RELEASE_VERSION: "2.6.1", RELEASE_SHA: "a".repeat(40),
      SIMULATION_EXPERIENCE_MODE: "disabled", SIMULATION_AI_MODE: "authored-only", TRAVEL_ATLAS_MODE: "disabled",
      RATE_LIMIT_SALT: "example-publication-fixture-rate-limit-salt",
      FIXTURES: { public: fixture, hidden: fixtureRow(true), invalid: { ...fixture, contentHash: "0".repeat(64) }, missing: "missing" },
    },
    outboundService: () => { outboundRequests += 1; return new Response("External requests prohibited", { status: 599 }); },
  });
  const request = (route, state = "public") => worker.dispatchFetch(origin + route, {
    headers: { "cf-connecting-ip": "203.0.113.4", "x-fixture-state": state },
  });
  try {
    const routes = ["/", "/about", "/work", "/work?bucket=products-open-source", "/work?bucket=products-open-source&topic=agent-systems&year=2026", "/work/wandb-mcp-server", "/sitemap.xml"];
    for (const route of routes) {
      const response = await request(route);
      assert.equal(response.status, 200, `${route}: ${await response.clone().text()}`);
      assert.equal(response.headers.get("x-fixture-publication-reads"), "1", route);
      assert.equal(response.headers.get("x-fixture-publication-validations"), "1", route);
    }
    const [visible, hidden] = await Promise.all([
      request("/sitemap.xml"),
      request("/sitemap.xml", "hidden"),
    ]);
    assert.equal(visible.status, 200);
    assert.equal(hidden.status, 200);
    assert.match(await visible.text(), /<loc>https:\/\/anish-shah-is.online\/work\/wandb-mcp-server<\/loc>/);
    assert.doesNotMatch(await hidden.text(), /<loc>https:\/\/anish-shah-is.online\/work\/wandb-mcp-server<\/loc>/);
    assert.equal(hidden.headers.get("x-fixture-publication-reads"), "1");
    for (const state of ["invalid", "missing"]) {
      const response = await request("/about", state);
      assert.equal(response.status, 503);
      assert.equal(response.headers.get("x-fixture-publication-reads"), "1");
    }
    const malformed = await request("/work?page=2x");
    assert.equal(malformed.status, 400);
    assert.equal(malformed.headers.get("x-fixture-publication-reads"), "0");
    for (const route of ["/_next/rsc", "/work", "/%5fnext/rsc"]) {
      const response = await worker.dispatchFetch(origin + route, {
        method: "POST",
        headers: { "next-action": "malformed", origin: "https://untrusted.example" },
        body: "x".repeat(100_000),
      });
      assert.equal(response.status, 400, route);
      assert.equal(await response.text(), "Bad Request", route);
      assert.equal(response.headers.get("x-fixture-publication-reads"), "0", route);
      assert.match(response.headers.get("cache-control"), /no-store/, route);
    }
    // Files from an earlier release: only a page's own script request is answered.
    for (const [route, destination, status] of [
      ["/_next/static/chunks/index-00000000.js", "script", 200],
      ["/_next/static/chunks/index-00000000.js", "empty", 404],
      ["/_next/static/css/page.00000000.css", "style", 404],
    ]) {
      const response = await worker.dispatchFetch(origin + route, {
        headers: { "cf-connecting-ip": "203.0.113.4", "sec-fetch-dest": destination },
      });
      assert.equal(response.status, status, `${destination} ${route}`);
      assert.equal(response.headers.get("x-fixture-publication-reads"), "0", route);
      assert.match(response.headers.get("cache-control"), /no-store/, route);
      if (status === 200) assert.match(await response.text(), /location\.reload\(\)/);
    }
    await exercisePortfolioLookup(worker);
    assert.equal(outboundRequests, 0);
  } finally { await worker.dispose(); }
});

async function exercisePortfolioLookup(worker) {
  const validate = new Ajv({ format: "full" }).compile(schema);
  const empty = { type: "portfolio.context", version: 1, audience: "public", status: "unavailable" };
  const work = { kind: "work", id: "group:products:wandb-mcp" };
  const play = { kind: "play", id: "play:cedar" };
  const lookup = async (selector, {
    method = "POST", state = "public", status = 200, reads = 1, headers = {}, query = "",
  } = {}) => {
    const response = await worker.dispatchFetch(origin + "/api/portfolio/context/v1" + query, {
      method,
      headers: {
        "content-type": "application/json", "cf-connecting-ip": "203.0.113.4", "x-fixture-state": state, ...headers,
      },
      body: method === "GET" ? undefined : typeof selector === "string" ? selector : JSON.stringify(selector),
    });
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify({ selector, state, result }));
    assert.equal(response.headers.get("x-fixture-publication-reads"), String(reads));
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.match(response.headers.get("x-robots-tag"), /noindex/);
    assert.ok(validate(result), JSON.stringify(validate.errors));
    if (status !== 200) assert.deepEqual(result, empty);
    if (result.status === "available") {
      assert.equal(response.headers.get("x-fixture-publication-validations"), "1");
      assert.equal(Date.parse(result.expires_at) - Date.parse(result.checked_at), 60_000);
      assert.equal(new Set(result.items.map(item => item.id)).size, result.items.length);
    }
    return result;
  };

  const [visible, withdrawn] = await Promise.all([lookup(work), lookup(work, { state: "hidden" })]);
  assert.equal(visible.items[0].path, "/work/wandb-mcp-server");
  assert.deepEqual(withdrawn, empty);
  assert.deepEqual(await lookup({ kind: "work", id: "group:unknown:missing" }), empty);
  assert.equal((await lookup(work)).snapshot_id, visible.snapshot_id);
  const caption = await lookup({ kind: "work", topic: "image captioning" });
  assert.equal(caption.items[0].title, "Applied ML notebooks");
  assert.equal(caption.items[0].path, "/work/applied-ml-notebooks");
  assert.equal((await lookup({ kind: "work", topic: "Keras image captioning" })).items[0].id, caption.items[0].id);
  const lab = await lookup({ kind: "work", topic: "Fully Connected Weave lab" });
  assert.ok(lab.items.some(item => item.id === "group:portfolio:your-agent-learned-to-cheat"));
  assert.equal((await lookup({ kind: "work", topic: "Agents" })).items.length, 3);
  assert.deepEqual((await lookup(play)).items, [{
    kind: "play", id: "play:cedar", title: "Cedar Trace",
    summary: "Change the budget and see which drainage designs pass across four storms.", path: "/play/projects/cedar-trace",
  }]);
  for (const [topic, id, primary] of [
    ["Orbit", "flowblock", "hero-hold"], ["Boxjack", "commander", "lantern-crew"], ["Sunrise", "etch", "sunrise"],
  ]) {
    const result = await lookup({ kind: "play", topic });
    assert.equal(result.items[0].id, "play:" + id);
    assert.equal(result.items[0].path, "/play/projects/" + primary);
  }
  assert.equal((await lookup({ kind: "work", id: "group:standalone:wk-fp-0099" })).items[0].title, "Toraneko guitar tabs");
  for (const [id, topic] of [
    ["reabd", "Reabd"], ["naviwatch", "NaviWatch"], ["pedal-partner", "PedalPartner"], ["home-pi", "Home Pi"],
  ]) {
    assert.deepEqual(await lookup({ kind: "play", id: "play:" + id }), empty);
    assert.deepEqual(await lookup({ kind: "play", topic }), empty);
  }
  assert.deepEqual(await lookup({ kind: "play", id: "play:orbit" }), empty);
  assert.deepEqual(await lookup({ kind: "play", id: "play:namecode" }), empty);
  assert.deepEqual(await lookup({ kind: "play", id: "play:spotify" }), empty);
  for (const selector of [work, play]) {
    for (const state of ["invalid", "missing"]) await lookup(selector, { state, status: 503 });
  }
  for (const [status, options] of [
    [405, { method: "GET" }], [405, { method: "PUT" }], [400, { query: "?topic=private" }],
    [415, { headers: { "content-type": "text/plain" } }],
    [429, { headers: { "x-fixture-limit": "1" } }],
    [503, { headers: { "x-fixture-no-limiter": "1" } }],
    [404, { headers: { "x-fixture-no-release": "1" } }],
  ]) await lookup(work, { ...options, status, reads: 0 });
  await lookup(" ".repeat(513), { status: 413, reads: 0 });
  for (const selector of [
    "{", null, [], {}, { ...play, kind: "work" }, { ...work, topic: "MCP" },
    { ...work, access: "owner" }, { ...play, transcript: "redacted" },
    { kind: "work", topic: "" }, { kind: "work", topic: "https://example.org" },
  ]) await lookup(selector, { status: 400, reads: 0 });
}
