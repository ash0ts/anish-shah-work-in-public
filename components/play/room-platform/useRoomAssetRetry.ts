"use client";

import { useCallback, useEffect, useRef } from "react";

const MAX_RETRY_ASSETS = 12;
const RETRY_DOWNLOAD_BUDGET_MS = 3_000;
const preloadSelector = 'link[rel="modulepreload"], link[rel="stylesheet"]';

function firstPartyPreload(link: HTMLLinkElement) {
  let url: URL;
  try {
    url = new URL(link.href, window.location.href);
  } catch {
    return null;
  }
  if (url.origin !== window.location.origin || url.search || url.hash) return null;
  const isChunk = link.rel === "modulepreload" &&
    /^\/_next\/static\/chunks\/[\w.-]+\.js$/u.test(url.pathname);
  const isStyle = link.rel === "stylesheet" &&
    /^\/_next\/static\/css\/[\w.-]+\.css$/u.test(url.pathname);
  return isChunk || isStyle ? url.pathname : null;
}

/** Scope cache repair to Vite preloads added while the Room is starting. */
export function useRoomAssetRetry(watching: boolean) {
  const failed = useRef(new Set<string>());
  const beforeStartup = useRef(new Set<HTMLLinkElement>());
  const loaded = useRef(new Set<HTMLLinkElement>());
  const active = useRef<AbortController | null>(null);
  const cancelAssetRetry = useCallback(() => {
    const controller = active.current;
    active.current = null;
    controller?.abort();
  }, []);

  useEffect(() => {
    if (!watching) return;
    beforeStartup.current = new Set(document.querySelectorAll<HTMLLinkElement>(preloadSelector));
    loaded.current.clear();
    const observe = (event: Event) => {
      const link = event.target;
      if (!(link instanceof HTMLLinkElement) || beforeStartup.current.has(link)) return;
      const path = firstPartyPreload(link);
      if (!path) return;
      if (event.type === "load") {
        loaded.current.add(link);
        failed.current.delete(path);
      } else if (failed.current.size < MAX_RETRY_ASSETS) {
        failed.current.add(path);
      }
    };
    document.addEventListener("error", observe, true);
    document.addEventListener("load", observe, true);
    return () => {
      document.removeEventListener("error", observe, true);
      document.removeEventListener("load", observe, true);
      cancelAssetRetry();
    };
  }, [cancelAssetRetry, watching]);

  const retryRoomAssets = useCallback((href: string, includePending: boolean) => {
    if (active.current) return true;
    const paths = new Set(failed.current);
    if (includePending) {
      for (const link of document.querySelectorAll<HTMLLinkElement>(preloadSelector)) {
        if (paths.size >= MAX_RETRY_ASSETS) break;
        if (beforeStartup.current.has(link) || loaded.current.has(link)) continue;
        const path = firstPartyPreload(link);
        if (path) paths.add(path);
      }
    }
    if (!paths.size) return false;

    const initialLocation = window.location.href;
    const controller = new AbortController();
    active.current = controller;
    const timer = window.setTimeout(() => controller.abort(), RETRY_DOWNLOAD_BUDGET_MS);
    // WebKit can keep a failed preload across document navigations. Reload the
    // affected hashed asset(s) first, then give the Room a new module registry.
    void Promise.allSettled([...paths].map(async (path) => {
      const response = await fetch(path, {
        cache: "reload",
        credentials: "omit",
        mode: "same-origin",
        redirect: "error",
        signal: controller.signal,
      });
      if (response.ok) await response.arrayBuffer();
    })).then(() => {
      window.clearTimeout(timer);
      if (active.current !== controller) return;
      active.current = null;
      if (window.location.href === initialLocation) window.location.assign(href);
    });
    return true;
  }, []);

  return { cancelAssetRetry, retryRoomAssets };
}
