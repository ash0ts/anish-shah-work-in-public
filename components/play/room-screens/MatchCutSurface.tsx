"use client";

import { type ReactNode, useEffect } from "react";
import { useExperienceAudio } from "@/components/experience-audio/ExperienceAudioProvider";
import type { RoomObjectId } from "../room-platform/room-types";

const ENTRY_CUE_BY_OBJECT = {
  watch: "watch-power",
  read: "read-page",
  collect: "collect-crate",
  play: "play-computer-boot",
  move: "move-tv",
  travel: "travel-globe",
} as const satisfies Partial<Record<RoomObjectId, string>>;

/** Render the destination at its final scale from the server markup onward. */
export function MatchCutSurface({
  children,
  className,
  objectId,
  surface,
}: {
  children: ReactNode;
  className: string;
  objectId: RoomObjectId;
  surface: string;
}) {
  const { enabled: audioEnabled, playCue } = useExperienceAudio();

  useEffect(() => {
    if (!audioEnabled || objectId === "listen" || objectId === "rig") return;
    playCue(ENTRY_CUE_BY_OBJECT[objectId]);
  }, [audioEnabled, objectId, playCue]);

  return (
    <div
      className={className}
      data-match-cut-object={objectId}
      data-match-cut-state="settled"
      data-match-cut-surface={surface}
    >
      {children}
    </div>
  );
}
