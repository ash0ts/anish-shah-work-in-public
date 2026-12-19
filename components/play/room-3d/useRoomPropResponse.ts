import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import { FREQUENCIES } from "@/lib/play-side-projects";
import type { RoomObjectId } from "../room-platform/room-types";
import { useAfterDark } from "./AfterDarkContext";
import { roomPropProgress, roomPropTarget } from "./room-prop-response";

export function useRoomPropResponse(
  id: RoomObjectId,
  active: boolean,
  selected: boolean,
  apply: (progress: number, light: number) => void,
) {
  const invalidate = useThree(state => state.invalidate);
  const { levels, frequency } = useAfterDark();
  const channel = FREQUENCIES[frequency].signs.findIndex(project => project.object === id);
  const motion = useRef({ from: 0, value: 0, light: 0, since: 0 });
  const target = roomPropTarget(id, active, selected);

  useLayoutEffect(() => {
    const pose = motion.current;
    pose.from = pose.value;
    pose.since = performance.now();
    invalidate();
  }, [target, invalidate]);

  // Read the updated skyline levels and settle the props before cube capture.
  useFrame((_, delta) => {
    const pose = motion.current;
    pose.value = roomPropProgress(pose.from, target, performance.now() - pose.since);
    const glow = active || selected ? 1 : channel < 0 || channel >= levels.length ? 0 : .8 * levels[channel];
    const diff = glow - pose.light;
    pose.light = Math.abs(diff) < .002
      ? glow
      : glow - diff * Math.exp(-29 * Math.min(.032, delta));
    apply(pose.value, pose.light);
    if (pose.value !== target || pose.light !== glow) invalidate();
  }, -2);
}
