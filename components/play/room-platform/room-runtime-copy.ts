// The Play layout (server) projects only the strings needed by the live
// Room. The Canvas and client controls never load the full site copy deck.
const roomRuntimeKeys = [
  "intro-title", "room-pocket-title", "room-opening-status", "pocket-stage-ready",
  "room-camera-label", "room-toolbar-label", "room-zoom-in", "room-zoom-out",
  "room-fit-control", "room-objects-control", "room-view-control", "room-close-panel",
  "room-use-list", "room-gesture-help", "room-turn-left", "room-turn-right",
  "room-tilt-up", "room-tilt-down",
] as const;

export type RoomRuntimeCopy = Readonly<Record<(typeof roomRuntimeKeys)[number], string>>;

export function projectRoomRuntimeCopy(copy: RoomRuntimeCopy): RoomRuntimeCopy {
  return Object.fromEntries(roomRuntimeKeys.map((key) => [key, copy[key]])) as RoomRuntimeCopy;
}
