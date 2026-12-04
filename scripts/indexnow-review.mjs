import { readFile } from "node:fs/promises";
import { PUBLIC_SITE_ORIGIN } from "../lib/site-constants.ts";

const [approvalFile, mode, ...unexpected] = process.argv.slice(2);
if (!approvalFile || unexpected.length || (mode && mode !== "--submit")) {
  throw new Error("Usage: node scripts/indexnow-review.mjs <owner-review.json> [--submit]");
}
const approved = JSON.parse(await readFile(approvalFile, "utf8"));
const bucketIds = ["products-open-source", "courses-learning", "writing-research", "talks-programs"];
const collectionPaths = bucketIds.map((bucket) => `/work?bucket=${bucket}`);
const allowedPath = /^\/(?:about|work|sources|privacy|work\/[a-z0-9]+(?:-[a-z0-9]+)*|play(?:\/rig|\/move)?)?$/u;
if (!/^[a-f0-9]{40}$/u.test(approved.releaseSha ?? "") ||
    !Array.isArray(approved.changedPaths) || !approved.changedPaths.length || approved.changedPaths.length > 40 ||
    !approved.changedPaths.every((value) => typeof value === "string" && (allowedPath.test(value) || collectionPaths.includes(value)))) {
  throw new Error("Review one exact release and at most 40 changed public canonical paths.");
}
const urlList = [...new Set(approved.changedPaths)].map((value) => new URL(value, PUBLIC_SITE_ORIGIN).href);
const read = (url, init = {}) => fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(10_000) });
const sitemap = await read(PUBLIC_SITE_ORIGIN + "/sitemap.xml");
if (!sitemap.ok) throw new Error(`Canonical sitemap unavailable (HTTP ${sitemap.status}).`);
const published = new Set([...((await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/gu))].map(([, url]) => url.replaceAll("&amp;", "&")));
for (const url of urlList) {
  if (!published.has(url) && !(url.endsWith("/") && published.has(url.slice(0, -1)))) throw new Error("A changed URL is absent from the live sitemap.");
  const response = await read(url, { headers: { accept: "text/html" } });
  if (!response.ok || /noindex/i.test(response.headers.get("x-robots-tag") ?? "")) throw new Error("A changed URL is unreachable or is not indexable.");
  const html = await response.text();
  const canonical = html.match(/<link\b(?=[^>]*\brel="canonical")(?=[^>]*\bhref="([^"]+)")[^>]*>/iu)?.[1];
  if (canonical?.replaceAll("&amp;", "&") !== url || /<meta\b[^>]*name="robots"[^>]*noindex/iu.test(html)) {
    throw new Error("A changed URL is not its own indexable canonical.");
  }
}
if (!mode) {
  console.log(JSON.stringify({ mode: "dry-run", reviewedRelease: approved.releaseSha, urlList }, null, 2));
} else {
  if (process.env.OWNER_VERIFIED_LIVE_RELEASE_SHA !== approved.releaseSha) {
    throw new Error("Confirm the live SHA from the signed-in release checkpoint before submission.");
  }
  const key = process.env.INDEXNOW_PUBLIC_KEY;
  if (!/^[a-zA-Z0-9-]{8,128}$/u.test(key ?? "")) throw new Error("Supply the published IndexNow proof key.");
  const keyLocation = `${PUBLIC_SITE_ORIGIN}/${key}.txt`;
  const proof = await read(keyLocation);
  if (!proof.ok || (await proof.text()).trim() !== key) throw new Error("The public IndexNow proof file does not match.");
  const response = await read("https://www.bing.com/indexnow", {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: new URL(PUBLIC_SITE_ORIGIN).host, key, keyLocation, urlList }),
  });
  if (![200, 202].includes(response.status)) throw new Error(`Bing did not accept the submission (HTTP ${response.status}).`);
  console.log(JSON.stringify({ submitted: urlList.length, status: response.status, indexed: "not verified" }));
}
