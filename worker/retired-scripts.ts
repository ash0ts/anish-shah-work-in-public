import { REMOVED_SCRIPT } from "../lib/release-refresh";

const HASHED_SCRIPT = /^\/_next\/static\/chunks\/[\w.-]+-[\w-]{8}\.js$/;

/**
 * The asset layer answers for every file in the current release before the
 * Worker runs, so a script request that gets here names a file from an earlier
 * one. Only a page load gets the refresh; crawlers and direct requests get the
 * ordinary 404.
 */
export function retiredScriptResponse(
  request: Request,
  pathname: string,
): Response | null {
  if (
    request.method !== "GET" ||
    request.headers.get("sec-fetch-dest") !== "script" ||
    !HASHED_SCRIPT.test(pathname)
  ) {
    return null;
  }
  return new Response(REMOVED_SCRIPT, {
    headers: {
      "cache-control": "private, no-store",
      "content-type": "text/javascript; charset=utf-8",
      "x-robots-tag": "noindex, nofollow, noarchive",
    },
  });
}
