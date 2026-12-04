"use client";

import { PUBLIC_SITE_ORIGIN } from "@/lib/site-constants";
import {
  measurementPage,
  parseSiteMeasurement,
  SITE_MEASUREMENT_PATH,
  type MeasurementGroup,
  type SiteMeasurement,
} from "@/lib/site-measurement";

const preference = "site-measurement";
const changeEvent = "site-measurement-change";
let forceOff = false;
export type MeasurementPreference = "off" | "on" | "blocked";

export function measurementPreference(): MeasurementPreference {
  if (typeof window === "undefined") return "off";
  if ((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return "blocked";
  if (forceOff) return "off";
  try {
    return localStorage.getItem(preference) === "on" ? "on" : "off";
  } catch {
    return "off";
  }
}

export function changeMeasurementPreference(enabled: boolean): void {
  if (enabled && measurementPreference() === "blocked") return;
  forceOff = !enabled;
  try {
    if (enabled) localStorage.setItem(preference, "on");
    else localStorage.removeItem(preference);
    forceOff = false;
  } catch {
    // Refuse to collect when the preference cannot be stored.
  }
  window.dispatchEvent(new Event(changeEvent));
}

export function subscribeMeasurementPreference(callback: () => void): () => void {
  window.addEventListener(changeEvent, callback);
  window.addEventListener("storage", callback);
  window.addEventListener("pageshow", callback);
  return () => {
    window.removeEventListener(changeEvent, callback);
    window.removeEventListener("storage", callback);
    window.removeEventListener("pageshow", callback);
  };
}

export function activeMeasurementGroup(): MeasurementGroup | null {
  if (window.location.origin !== PUBLIC_SITE_ORIGIN) return null;
  const group = measurementPage(location.pathname, location.search);
  if (group === "project" && !document.querySelector("[data-public-project]")) return null;
  if (group === "room" && !document.querySelector("[data-room-overview]")) return null;
  if (group === "play" && !document.querySelector("[data-room-screen]")) return null;
  if (group === "rig" && !document.querySelector("[data-gear-rig]")) return null;
  return group;
}

export function recordSiteMeasurement(data: SiteMeasurement): void {
  if (!document.querySelector("[data-public-measurement]") ||
      measurementPreference() !== "on" || activeMeasurementGroup() !== data.group) return;
  const projected = parseSiteMeasurement(data);
  if (!projected) return;
  void fetch(SITE_MEASUREMENT_PATH, {
    method: "POST",
    headers: { "content-type": "application/json" },
    mode: "same-origin",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    cache: "no-store",
    keepalive: true,
    body: JSON.stringify(projected),
  }).catch(() => undefined);
}

export function currentMeasurementRoute(): string {
  // This transient value never leaves the browser.
  return location.pathname + location.search;
}
