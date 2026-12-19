import type { RoomObjectId } from "../room-platform/room-types";

export const ROOM_HOVER_DWELL_MS = 75;

// A skim across the room should catch the light, not pull every book and
// spin every record. Reserve each authored endpoint for actual selection.
const preview: Record<RoomObjectId, number> = {
  watch: .3, read: .24, listen: .6, collect: .24,
  play: .3, move: .3, travel: .2, rig: .72,
};

export function roomPropTarget(id: RoomObjectId, active: boolean, selected: boolean) {
  return selected ? 1 : active ? preview[id] : 0;
}

/** Elapsed time begins at the input change, never at the previous demand frame. */
export function roomPropProgress(from: number, to: number, elapsedMs: number) {
  const hovering = to > 0 && to < 1;
  // Re-entering during a reversal must not freeze the intermediate pose.
  const elapsed = elapsedMs - (hovering && from === 0 ? ROOM_HOVER_DWELL_MS : 0);
  const duration = hovering ? 150 : to === 1 ? 195 : 180;
  if (elapsed <= 0) return from;
  if (elapsed >= duration) return to;
  const t = elapsed / duration;
  return from + (to - from) * t * t * (3 - 2 * t);
}

/** Bounded, reversible responses around the physical pivots in the authored GLB. */
export function roomPropResponse(id: RoomObjectId, progress: number) {
  const t = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  return {
    offsetY: id === "listen" ? -.025 * t : 0,
    offsetZ: id === "read" ? .2 * t : 0,
    yaw: id === "collect" ? -.38 * t : id === "travel" ? Math.PI * .135 * t : 0,
    visible: id === "watch" || id === "play" || id === "move" ? t > .002 : true,
  };
}

/** A small, reversible glance; no clock, idle animation, or extra hit target. */
export function roomFamiliarPose(horizontalOffset: number | null) {
  const direction = horizontalOffset !== null && Number.isFinite(horizontalOffset)
    ? Math.max(-1, Math.min(1, horizontalOffset / 4)) : 0;
  return { yaw: direction * .45, roll: -direction * .08 };
}

/** Snap to a settled pose so the demand renderer stops invalidating frames. */
export function settleRoomPose(current: number, target: number, delta: number) {
  const dt = Number.isFinite(delta) ? Math.max(0, Math.min(delta, .05)) : 0;
  const next = target + (current - target) * Math.exp(-14 * dt);
  return Math.abs(next - target) < .001 ? target : next;
}
