"use client";

import Link from "next/link";
import { SITE_COPY } from "@/lib/copy";
import { useRoomExperience } from "./RoomExperienceProvider";
import styles from "./RoomOverview.module.css";

export function RoomEntryControl({ href }: { href: string }) {
  const { entry, fallbackReason, retryRoomAssets } = useRoomExperience();
  if (entry.offerOpen) {
    return <Link className={styles.entryLink} href={href} prefetch={false} data-room-enter-control>
      {SITE_COPY.play["room-open-control"]}
    </Link>;
  }
  const status = entry.offerRetry
    ? fallbackReason === "webgl-context-lost" ? "room-interrupted-body" : "room-startup-failure-body"
    : entry.opening ? "room-opening-status" : "room-fallback-body";
  return <div className={styles.entry}>
    <span className={styles.entryStatus} role="status" data-room-entry-status
      data-room-startup-failure={entry.offerRetry ? fallbackReason : undefined}
      data-room-measurement-fallback={entry.measurementFallback ? "" : undefined}>
      {SITE_COPY.play[status]}
    </span>
    {/* Preserve native link behavior. An ordinary activation can repair a
        failed preload before the document navigation resets the lazy import. */}
    {entry.offerRetry ? <a className={styles.entryLink} href={href} data-room-retry-control
      onClick={(event) => {
        if (event.defaultPrevented || event.button !== 0 ||
            event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (retryRoomAssets(href, fallbackReason === "room-startup-timeout")) event.preventDefault();
      }}>
      {SITE_COPY.play["room-retry-control"]}
    </a> : null}
  </div>;
}
