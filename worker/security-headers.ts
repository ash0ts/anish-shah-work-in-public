import type { HostedDeploymentTier } from "../lib/deployment-environment";

const INTERNAL_NONCE_HEADER = "x-anish-csp-nonce";
export const RELEASE_MARKER_HEADER = "x-anish-release-sha";

function sanitizedReleaseSha(value: string | undefined): string | null {
  return value && /^[a-f0-9]{40}$/.test(value) ? value : null;
}

export function isPrivatePath(pathname: string): boolean {
  return (
    pathname.startsWith("/api/") ||
    pathname === "/studio" ||
    pathname.startsWith("/studio/") ||
    pathname === "/signin-with-chatgpt" ||
    pathname === "/signout-with-chatgpt" ||
    pathname === "/callback"
  );
}

export function isPlayPath(pathname: string): boolean {
  return pathname === "/play" || pathname === "/play/" || pathname.startsWith("/play/");
}

export function isSimulationPath(pathname: string): boolean {
  return pathname === "/simulation" || pathname === "/simulation/";
}

function isPublicHtmlRequest(request: Request, pathname: string): boolean {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  if (isPrivatePath(pathname) || pathname.startsWith("/_")) return false;
  if (new URL(request.url).search) return false;
  const accept = request.headers.get("accept") ?? "";
  return accept.includes("text/html");
}

export function securityPolicy(
  nonce: string,
  development: boolean,
  deploymentTier: HostedDeploymentTier | null = null,
): string {
  const scriptSources = development
    ? `'self' 'nonce-${nonce}' 'unsafe-eval'`
    : `'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'`;
  // The bundled Meshopt decoder compiles WebAssembly. This narrowly permits
  // Wasm, not JavaScript eval/Function. Keep it on the document policy because
  // client navigation from Home to Play retains Home's original CSP.
  const connectSources = development ? "'self' ws: wss:" : "'self'";
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    `script-src ${scriptSources}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src ${connectSources}`,
    "media-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    deploymentTier === "preview"
      ? "frame-src 'none'"
      : "frame-src https://open.spotify.com https://strava-embeds.com https://www.strava.com",
    ...(development ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

export function nonceValue(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function privateJson(
  error: string,
  code: string,
  status: number,
): Response {
  return Response.json(
    { error, code },
    {
      status,
      headers: {
        "cache-control": "private, no-store",
        "x-robots-tag": "noindex, nofollow, noarchive",
      },
    },
  );
}

export function withRequestSecurityHeaders(
  headers: Headers,
  nonce: string,
  development: boolean,
  deploymentTier: HostedDeploymentTier | null = null,
): void {
  headers.set(
    "content-security-policy",
    securityPolicy(nonce, development, deploymentTier),
  );
  headers.set(INTERNAL_NONCE_HEADER, nonce);
}

export function securedResponse(
  response: Response,
  request: Request,
  nonce: string,
  development: boolean,
  pathname = new URL(request.url).pathname,
  deploymentTier: HostedDeploymentTier | null = null,
  releaseSha?: string,
): Response {
  if (response.status === 101) return response;
  const url = new URL(request.url);
  const headers = new Headers(response.headers);
  headers.set(
    "content-security-policy",
    securityPolicy(nonce, development, deploymentTier),
  );
  headers.set("x-content-type-options", "nosniff");
  headers.set("x-frame-options", "DENY");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  headers.set(
    "permissions-policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
  );
  headers.set("cross-origin-opener-policy", "same-origin");
  headers.set("cross-origin-resource-policy", "same-origin");
  // A preview readiness probe must be able to distinguish the requested
  // immutable build from an older Worker still serving the same hostname.
  // Never preserve an application-supplied marker or reflect malformed env.
  headers.delete(RELEASE_MARKER_HEADER);
  const servedReleaseSha = sanitizedReleaseSha(releaseSha);
  if (deploymentTier === "preview" && servedReleaseSha) {
    headers.set(RELEASE_MARKER_HEADER, servedReleaseSha);
  }
  if (url.protocol === "https:") {
    headers.set("strict-transport-security", "max-age=31536000");
  }
  if (deploymentTier === "staging" || deploymentTier === "preview") {
    headers.set(
      "x-robots-tag",
      "noindex, nofollow, noarchive, nosnippet, noimageindex",
    );
    if (!/^\/(?:_next|assets)\/.*\.[a-f0-9]{8,}\./i.test(url.pathname)) {
      headers.set("cache-control", "private, no-store");
    }
  } else if (isPrivatePath(pathname)) {
    headers.set("cache-control", "private, no-store");
    headers.set("x-robots-tag", "noindex, nofollow, noarchive");
  } else if (isPlayPath(pathname) || isSimulationPath(pathname)) {
    // Play and Simulation can include publication-gated provider state in
    // their server-rendered fallbacks. Never let a shared cache outlive an
    // unpublish, disconnect, or permission change.
    headers.set("cache-control", "private, no-store");
  } else if (isPublicHtmlRequest(request, pathname) && response.ok) {
    // A page names hashed files that the next release removes, so a browser may
    // keep a copy for Back but has to check for the current page on each visit.
    // Safari applies stale-while-revalidate to whole pages; never allow it here.
    headers.set("cache-control", "private, no-cache");
  }
  // Prevent edge script injection without changing the response's cache scope.
  if (/^text\/html(?:;|$)/i.test(headers.get("content-type") ?? "")) {
    const cache = headers.get("cache-control");
    if (!cache?.split(",").some((directive) => directive.trim().toLowerCase() === "no-transform")) {
      headers.set("cache-control", cache ? `${cache}, no-transform` : "no-transform");
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
