"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useRoomExperience } from "./RoomExperienceProvider";
import type { RoomObjectId } from "./room-object-contract";

export function RoomDirectoryLink({ id, href, children }: { id: RoomObjectId; href: string; children: ReactNode }) {
  const { cancelRoomStartup } = useRoomExperience();
  return <Link href={href} prefetch={false} onNavigate={cancelRoomStartup}
    data-room-object-link={id} data-play-rig-link={id === "rig" ? "" : undefined}>{children}</Link>;
}
