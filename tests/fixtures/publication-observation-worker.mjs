// Test-only wrapper around the unmodified built application. Never deployed.
import { withEnv } from "cloudflare:workers";
import { AsyncLocalStorage } from "node:async_hooks";
import application from "../../dist/server/index.js";

const observations = new AsyncLocalStorage();
const digest = crypto.subtle.digest.bind(crypto.subtle);
crypto.subtle.digest = async (algorithm, data) => {
  const observation = observations.getStore();
  if (observation && new TextDecoder().decode(data).startsWith('{"schemaVersion":"1.1","baseContentVersion":')) {
    observation.validations += 1;
  }
  return digest(algorithm, data);
};

const observationWorker = {
  async fetch(request, bindings, context) {
    // Finish the test runner's loopback upload before invoking the application.
    // Otherwise an immediate rejection can reset Undici's still-writing socket
    // on Linux. The unmodified application still receives the full oversized
    // body; production does not use this wrapper or consume rejected bodies.
    if (request.method === "POST") {
      request = new Request(request, { body: await request.arrayBuffer() });
    }
    const state = request.headers.get("x-fixture-state") ?? "public";
    const row = bindings.FIXTURES[state];
    if (!row) return new Response("Unknown fixture", { status: 400 });
    const observation = { reads: 0, validations: 0 };
    const database = {
      prepare(sql) {
        if (sql.startsWith("SELECT value_json FROM editorial_settings") && bindings.MEASUREMENT_SINK) {
          return { bind: () => ({ first: async () => ({ value_json: '{"enabled":true}' }) }) };
        }
        if (!sql.includes("publication.current")) throw new Error("Unexpected fixture query");
        return { async first() {
          observation.reads += 1;
          return row === "missing" ? null : row;
        } };
      },
    };
    const env = { ...bindings, DB: database, WORK_RATE_LIMITER: { async limit({ key }) {
      if (request.headers.has("x-fixture-limit")) return { success: !key.startsWith("portfolio-context:") };
      return { success: true };
    } } };
    if (request.headers.has("x-fixture-no-release")) delete env.RELEASE_SHA;
    if (request.headers.has("x-fixture-no-limiter")) delete env.WORK_RATE_LIMITER;
    if (bindings.MEASUREMENT_SINK) {
      env.SITE_MEASUREMENT_RATE_LIMITER = { async limit() { return { success: true }; } };
      env.SITE_MEASUREMENT = { writeDataPoint(point) {
        context.waitUntil(bindings.MEASUREMENT_SINK.fetch("https://fixture.invalid/measurement", {
          method: "POST", body: JSON.stringify(point),
        }));
      } };
    }
    return observations.run(observation, () => withEnv(env, async () => {
      const response = await application.fetch(request, env, context);
      // Consume streaming SSR inside the context, including late metadata.
      const body = await response.text();
      const headers = new Headers(response.headers);
      headers.set("x-fixture-publication-reads", String(observation.reads));
      headers.set("x-fixture-publication-validations", String(observation.validations));
      return new Response([204, 205, 304].includes(response.status) ? null : body, { status: response.status, headers });
    }));
  },
};

export default observationWorker;
