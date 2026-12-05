import type { ReactNode } from "react";
import { RoomExperienceProvider } from "@/components/play/room-platform/RoomExperienceProvider";
import { ROOM_OBJECTS } from "@/components/play/room-platform/room-registry";
import type { RoomObjectId } from "@/components/play/room-platform/room-object-contract";
import { travelAtlasEnabled } from "@/lib/server/travel";
import { simulationExperienceVisible } from "@/lib/server/simulation/mode";

const announcementLabels = Object.fromEntries(
  ROOM_OBJECTS.map(({ id, title, label, object }) => [id, { title, label, object }]),
) as Record<RoomObjectId, { title: string; label: string; object: string }>;

export default function PlayLayout({ children }: { children: ReactNode }) {
  return (
    <RoomExperienceProvider
      announcementLabels={announcementLabels}
      simulationEnabled={simulationExperienceVisible()}
      travelEnabled={travelAtlasEnabled()}
    >
      {children}
    </RoomExperienceProvider>
  );
}
