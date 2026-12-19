export const ROOM_ZOOM_STEPS = [1, 1.2, 1.4, 1.6] as const;
export const ROOM_FIT_ZOOM = ROOM_ZOOM_STEPS[0];
export const ROOM_APPROACH_DURATION_MS = 280;

export function clampRoomZoom(value: number): number {
  return Number.isFinite(value)
    ? Math.max(ROOM_FIT_ZOOM, Math.min(ROOM_ZOOM_STEPS[3], value))
    : ROOM_FIT_ZOOM;
}

export function stepRoomZoom(current: number, direction: -1 | 1): number {
  const zoom = clampRoomZoom(current);
  return direction === 1
    ? (ROOM_ZOOM_STEPS.find((step) => step > zoom + 0.001) ?? ROOM_ZOOM_STEPS[3])
    : (ROOM_ZOOM_STEPS.findLast((step) => step < zoom - 0.001) ?? ROOM_FIT_ZOOM);
}

export function zoomFromPinch(start: number, initialDistance: number, distance: number): number {
  return clampRoomZoom(initialDistance > 0 && Number.isFinite(distance)
    ? start * (distance / initialDistance)
    : start);
}
