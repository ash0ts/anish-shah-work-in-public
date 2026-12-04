"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { measurementEntrySource, measurementPage, type MeasurementTiming } from "@/lib/site-measurement";
import { SITE_COPY } from "@/lib/copy";
import {
  activeMeasurementGroup,
  changeMeasurementPreference,
  currentMeasurementRoute,
  measurementPreference,
  recordSiteMeasurement,
  subscribeMeasurementPreference,
} from "./measurement-client";

const serverPreference = () => "off" as const;

export function MeasurementChoice({ className }: { className?: string }) {
  const preference = useSyncExternalStore(subscribeMeasurementPreference, measurementPreference, serverPreference);
  const pathname = usePathname();
  const search = useSearchParams();
  if (!measurementPage(pathname, search.size ? `?${search.toString()}` : "") && pathname !== "/privacy") return null;
  return (
    <label className={className}>
      <input
        type="checkbox"
        checked={preference === "on"}
        disabled={preference === "blocked"}
        onChange={(event) => changeMeasurementPreference(event.currentTarget.checked)}
      />
      {preference === "blocked"
        ? SITE_COPY.site["measurement-gpc"]
        : SITE_COPY.site["measurement-choice"]}
    </label>
  );
}

export function PublicMeasurement() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const preference = useSyncExternalStore(subscribeMeasurementPreference, measurementPreference, serverPreference);
  const first = useRef<{ path: string; allowed: boolean; current: boolean } | null>(null);
  const last = useRef("");
  const roomOutcome = useRef({ ready: false, fallback: false });
  const roomStartedAt = useRef(0);

  useEffect(() => {
    if (first.current !== null) return;
    const path = currentMeasurementRoute();
    const group = activeMeasurementGroup();
    const navigation = performance.getEntriesByType("navigation")[0];
    // A delayed hydration after client-side navigation is not a new document
    // load. Also keep pre-consent buffered timings out on first opt-in.
    const initial = navigation?.name.split("#")[0] === location.href.split("#")[0];
    const allowed = Boolean(initial && group && measurementPreference() === "on");
    const visit = { path, allowed, current: allowed };
    first.current = visit;
    if (!allowed || !group) return;

    const referrer = document.referrer;
    if (!referrer.startsWith(`${location.origin}/`)) {
      recordSiteMeasurement({ event: "entry", group, source: measurementEntrySource(location.search, referrer) });
    }
    void import("web-vitals").then(({ onLCP, onINP, onCLS }) => {
      const report = (event: MeasurementTiming) => ({ value }: { value: number }) => {
        if (visit.current && currentMeasurementRoute() === path) recordSiteMeasurement({ event, group, value });
      };
      onLCP(report("lcp"));
      onINP(report("inp"));
      onCLS(report("cls"));
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    const route = currentMeasurementRoute();
    if (first.current && (first.current.path !== route || measurementPreference() !== "on")) {
      first.current.current = false;
    }
    const group = activeMeasurementGroup();
    if (last.current !== route) {
      last.current = route;
      roomOutcome.current = { ready: false, fallback: false };
      roomStartedAt.current = first.current?.allowed && first.current.path === route && first.current.current
        ? 0 : performance.now();
      if (group === "project") recordSiteMeasurement({ event: "project_open", group });
      if (group === "rig") recordSiteMeasurement({ event: "rig_open", group });
      if (group === "room") recordSiteMeasurement({ event: "room_open", group });
    }
    if (preference !== "on" || !group) return;

    const artifact = (event: MouseEvent) => {
      if (event.defaultPrevented || !(event.target instanceof Element) ||
          !event.target.closest("a[data-measure-artifact]")) return;
      recordSiteMeasurement({ event: "artifact_click", group: "project" });
    };
    if (group === "project") {
      document.addEventListener("click", artifact);
      document.addEventListener("auxclick", artifact);
      return () => {
        document.removeEventListener("click", artifact);
        document.removeEventListener("auxclick", artifact);
      };
    }

    if (group !== "room") return;
    const outcome = roomOutcome.current;
    const reportOutcome = () => {
      if (currentMeasurementRoute() !== route || measurementPreference() !== "on") return;
      if (!outcome.ready && document.querySelector('[data-room-ready="true"]')) {
        outcome.ready = true;
        recordSiteMeasurement({ event: "room_ready", group, value: performance.now() - roomStartedAt.current });
      }
      if (!outcome.fallback && document.querySelector("[data-room-measurement-fallback]")) {
        outcome.fallback = true;
        recordSiteMeasurement({ event: "room_fallback", group });
      }
    };
    const observer = new MutationObserver(reportOutcome);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-room-ready", "data-room-measurement-fallback"],
    });
    reportOutcome();
    return () => observer.disconnect();
  }, [pathname, search, preference]);

  return <span hidden data-public-measurement />;
}
