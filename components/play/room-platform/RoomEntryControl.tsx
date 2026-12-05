"use client";

import Link from "next/link";
import { useRoomExperience } from "./RoomExperienceProvider";

export function RoomEntryControl({ href, messages, classes }: {
  href: string;
  messages: { open: string; retry: string; interrupted: string; failed: string; opening: string; fallback: string };
  classes: { link: string; container: string; status: string };
}) {
  const { entry, fallbackReason, retryRoomAssets } = useRoomExperience();
  if (entry.offerOpen) {
    return <Link className={classes.link} href={href} prefetch={false} data-room-enter-control>
      {messages.open}
    </Link>;
  }
  const status = entry.offerRetry
    ? fallbackReason === "webgl-context-lost" ? messages.interrupted : messages.failed
    : entry.opening ? messages.opening : messages.fallback;
  return <div className={classes.container}>
    <span className={classes.status} role="status" data-room-entry-status
      data-room-startup-failure={entry.offerRetry ? fallbackReason : undefined}
      data-room-measurement-fallback={entry.measurementFallback ? "" : undefined}>
      {status}
    </span>
    {/* Preserve native link behavior. An ordinary activation can repair a
        failed preload before the document navigation resets the lazy import. */}
    {entry.offerRetry ? <a className={classes.link} href={href} data-room-retry-control
      onClick={(event) => {
        if (event.defaultPrevented || event.button !== 0 ||
            event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (retryRoomAssets(href, fallbackReason === "room-startup-timeout")) event.preventDefault();
      }}>
      {messages.retry}
    </a> : null}
  </div>;
}
