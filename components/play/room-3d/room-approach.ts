import { Vector3 } from "three";
import type { RoomObjectDefinition } from "../room-platform/room-types";
import { ROOM_SCENE_OBJECTS } from "./room-scene-layout.ts";

export type RoomApproachPoseId = RoomObjectDefinition["approachPoseId"];

// Aim at the actual hardware. The points are in each prop's local frame and
// inherit placement changes from the same layout as the visible geometry.
export const ROOM_APPROACH_POSES = {
  "watch-approach":   { id: "watch",   point: [0, 1.06, .3] },
  "read-approach":    { id: "read",    point: [0, 1.94, .32] },
  "listen-approach":  { id: "listen",  point: [0, 1.08, .29] },
  "collect-approach": { id: "collect", point: ROOM_SCENE_OBJECTS.collect.layout.motionPivot },
  "play-approach":    { id: "play",    point: [-.35, 2.05, .3] },
  "move-approach":    { id: "move",    point: [0, 1.38, -.74] },
  "travel-approach":  { id: "travel",  point: ROOM_SCENE_OBJECTS.travel.layout.motionPivot },
  "rig-approach":     { id: "rig",     point: [-.56, .8, 0] },
} as const satisfies Record<RoomApproachPoseId, {
  id: keyof typeof ROOM_SCENE_OBJECTS; point: readonly number[];
}>;

export function roomApproachPoint(pose: RoomApproachPoseId, pocket: boolean) {
  const { id, point } = ROOM_APPROACH_POSES[pose];
  const layout = ROOM_SCENE_OBJECTS[id].layout;
  const target = new Vector3().fromArray(point)
    .multiplyScalar(layout.scale).applyAxisAngle(new Vector3(0, 1, 0), layout.rotation)
    .add(new Vector3().fromArray(layout.position)).multiplyScalar(pocket ? .92 : 1);
  target.y -= pocket ? .8 : .55;
  return target;
}

// Smooth position and velocity at both ends, with no spring or overshoot.
export function roomApproachEase(elapsed: number) {
  const t = Math.min(1, Math.max(0, elapsed));
  return t * t * (3 - 2 * t);
}
