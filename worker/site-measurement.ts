import { PUBLIC_SITE_ORIGIN } from "../lib/site-constants";
import {
  SITE_MEASUREMENT_BODY_LIMIT,
  SITE_MEASUREMENT_PATH,
  parseSiteMeasurement,
} from "../lib/site-measurement";
import { siteMeasurementEnabled } from "../lib/server/site-measurement-settings";
import { throttleSiteMeasurement } from "./rate-limiting";
import type { WorkerEnv } from "./runtime-types";

const privateHeaders = {
  "cache-control": "private, no-store",
  "x-robots-tag": "noindex, nofollow, noarchive",
};

function result(status: number, extra: HeadersInit = {}): Response {
  return new Response(null, { status, headers: { ...privateHeaders, ...extra } });
}

export async function collectSiteMeasurement(request: Request, env: WorkerEnv): Promise<Response> {
  const url = new URL(request.url);
  if (env.DEPLOYMENT_TIER !== "production" || env.NODE_ENV !== "production" ||
      env.SITE_URL !== PUBLIC_SITE_ORIGIN || url.origin !== PUBLIC_SITE_ORIGIN ||
      url.pathname !== SITE_MEASUREMENT_PATH || url.search) return result(404);
  if (request.method !== "POST") return result(405, { allow: "POST" });
  const fetchSite = request.headers.get("sec-fetch-site");
  if (
    request.headers.get("origin") !== PUBLIC_SITE_ORIGIN ||
    (fetchSite !== null && fetchSite !== "same-origin") ||
    request.headers.has("cookie") || request.headers.has("authorization") || request.headers.has("referer")
  ) return result(403);
  if (request.headers.get("sec-gpc") === "1") return result(204);
  if (request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() !== "application/json" ||
      request.headers.has("content-encoding")) return result(415);
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > SITE_MEASUREMENT_BODY_LIMIT)) {
    return result(413);
  }
  if (!request.body) return result(400);
  const limited = await throttleSiteMeasurement(env, request);
  if (limited) return limited;
  const reader = request.body.getReader();
  const body = new Uint8Array(SITE_MEASUREMENT_BODY_LIMIT);
  let offset = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (offset + value.byteLength > body.length) {
        await reader.cancel().catch(() => undefined);
        return result(413);
      }
      body.set(value, offset);
      offset += value.byteLength;
    }
    const data = parseSiteMeasurement(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body.subarray(0, offset))));
    if (!data) return result(400);
    if (!env.SITE_MEASUREMENT || !(await siteMeasurementEnabled(env.DB))) return result(204);
    try {
      env.SITE_MEASUREMENT.writeDataPoint({
        blobs: [data.event, data.group, "source" in data ? data.source : ""],
        doubles: ["value" in data ? data.value : 1],
        indexes: [`${data.group}:${data.event}`],
      });
    } catch {
      // Measurements must not break an interaction or leak diagnostics.
    }
    return result(204);
  } catch {
    return result(400);
  } finally {
    reader.releaseLock();
  }
}
