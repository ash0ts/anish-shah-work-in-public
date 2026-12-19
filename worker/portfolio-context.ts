import { PUBLIC_SITE_ORIGIN } from "../lib/site-constants";
import { getPublicContentViewFromStores } from "../lib/server/public-content";
import { lookupPortfolio, parsePortfolioSelector, unavailable } from "../lib/server/portfolio-context";
import { throttleWorkRead } from "./rate-limiting";
import { boundedApiWrite } from "./request-limits";
import type { WorkerEnv } from "./runtime-types";

export const PORTFOLIO_CONTEXT_PATH = "/api/portfolio/context/v1";

function reject(status: number, headers?: HeadersInit) {
  return Response.json(unavailable, { status, headers });
}

// JSON POST keeps the selector out of URLs. The worker's origin, Access,
// preview, server-action and response header policies still apply.
export async function portfolioContextResponse(request: Request, env: WorkerEnv) {
  const url = new URL(request.url);
  const local = env.NODE_ENV === "development" && url.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (!local && (env.DEPLOYMENT_TIER !== "production" || url.origin !== PUBLIC_SITE_ORIGIN ||
      env.PUBLIC_CONTENT_MODE !== "d1_kv_required" || !/^[a-f0-9]{40}$/i.test(env.RELEASE_SHA ?? ""))) {
    return reject(404);
  }
  if (request.method !== "POST") return reject(405, { allow: "POST" });
  if (url.pathname !== PORTFOLIO_CONTEXT_PATH || url.search || url.hash) return reject(400);

  const limited = await throttleWorkRead(env, request, local, "portfolio-context");
  if (limited) return reject(limited.status, { "retry-after": limited.headers.get("retry-after") ?? "60" });
  const bounded = await boundedApiWrite(request, PORTFOLIO_CONTEXT_PATH, 512);
  if (bounded instanceof Response) return reject(bounded.status);
  const selector = parsePortfolioSelector(await bounded.json().catch(() => null));
  if (!selector) return reject(400);

  try {
    // A recovery snapshot could predate a withdrawal. Require the current
    // publication on every hosted request, even for a bundled Play example.
    const { bundle } = await getPublicContentViewFromStores(env.DB ?? null, null, { failClosed: !local });
    return Response.json(await lookupPortfolio(bundle, selector));
  } catch {
    return reject(503, { "retry-after": "60" });
  }
}
