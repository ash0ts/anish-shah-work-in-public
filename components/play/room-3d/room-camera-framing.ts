import type { RoomRotation } from "./room-math";
import { MathUtils, Spherical, Vector3 } from "three";
import { clampRoomZoom } from "../room-platform/room-view.ts";

/** Authored angles and lenses; the distance now fits the available stage. */
export const ROOM_CAMERA_FRAMING = {
  desktop: { position: [6.2, 5.4, 7.5], target: [0, 1.3, -0.42], fov: 46 },
  pocket: { position: [5.4, 6.6, 13.8], target: [0, 1.3, -0.4], fov: 44 },
} as const;

export type RoomViewProjection = "fisheye" | "wide-perspective" | "pocket-perspective";
export const ROOM_FISHEYE_LENS = 0.72;

// At the optical axis the reflection doubles the angle of the ray. A cube
// face therefore needs about the projected sphere radius in physical pixels.
// Drei multiplies the supplied resolution by DPR. Bound all six faces even
// on high-density displays, independently of the final drawing buffer.
export function roomFisheyeResolution(width: number, height: number, dpr: number) {
  const radius = Math.hypot(width, height) * (1 + ROOM_FISHEYE_LENS) / 2;
  const pixels = Math.min(1024, Math.ceil(radius * dpr));
  return pixels / dpr;
}

// Outside corners of the authored cutaway: the slab, rear wall and the two
// stepped sides. Don't fit an AABB's nonexistent ceiling over the front.
const roomOutline = [
  [-4.85, -0.42, -3.75], [-4.85, -0.42, 3.75],
  [4.85, -0.42, -3.75], [4.85, -0.42, 3.75],
  [-4.79, 5.34, -3.67], [4.79, 5.34, -3.67],
  [-4.80, 4.18, -0.02], [-4.80, 1.02, 3.61],
  [4.80, 0.50, 3.59],
] as const;

export function fitRoomCamera(projection: RoomViewProjection, width: number, height: number) {
  const pocket = projection === "pocket-perspective";
  const authored = pocket ? ROOM_CAMERA_FRAMING.pocket : ROOM_CAMERA_FRAMING.desktop;
  const back = new Vector3(...authored.position).sub(new Vector3(...authored.target)).normalize();
  const right = new Vector3(0, 1, 0).cross(back).normalize();
  const up = back.clone().cross(right);
  const center = new Vector3(0, 1.25, -0.3);
  const outline = roomOutline.map(([x, y, z]) => new Vector3(x, y, z)
    .multiplyScalar(pocket ? 0.92 : 1)
    .add(new Vector3(0, pocket ? -0.8 : -0.55, 0))
    .sub(center))
    .map((point) => [point.dot(right), point.dot(up), point.dot(back)] as const);
  const aspect = Math.max(1, width) / Math.max(1, height);
  // Leave room for the two lower rooftops on a portrait screen and
  // the two side streets in landscape, including near-square tablets.
  const fitEdge = aspect < 1.12
    ? Math.min(.885, .65 / aspect)
    : Math.min(.82, .53 * aspect);
  const tangent = Math.tan(authored.fov * Math.PI / 360);
  const radius = Math.hypot(width, height) * (0.5 + ROOM_FISHEYE_LENS / 2);
  const fisheye = projection === "fisheye";
  const nearDistance = Math.max(...outline.map((point) => point[2])) + 1.2;

  function centered(distance: number) {
    let x = 0, y = 0, span = 0;
    for (let pass = 0; pass < 5; pass += 1) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const [px, py, pz] of outline) {
        const dx = px - x, dy = py - y, depth = distance - pz;
        let screenX = dx / (depth * tangent * aspect);
        let screenY = dy / (depth * tangent);
        if (fisheye) {
          // Drei's fixed lens reflects rays on a sphere. A ray angle theta
          // therefore maps to the screen at sin(theta / 2) of its radius.
          const lateral = Math.hypot(dx, dy);
          const scale = lateral > 0
            ? radius * Math.sin(Math.atan2(lateral, depth) / 2) / lateral : 0;
          screenX = 2 * dx * scale / width;
          screenY = 2 * dy * scale / height;
        }
        minX = Math.min(minX, screenX);
        maxX = Math.max(maxX, screenX);
        minY = Math.min(minY, screenY);
        maxY = Math.max(maxY, screenY);
      }
      span = Math.max(-minX, maxX, -minY, maxY);
      if (pass === 4) break;
      x += (minX + maxX) / 2 * distance * (fisheye ? width / radius : tangent * aspect);
      y += (minY + maxY) / 2 * distance * (fisheye ? height / radius : tangent);
    }
    return { x, y, span };
  }

  let low = nearDistance;
  let high = 100;
  for (let step = 0; step < 18; step += 1) {
    const distance = (low + high) / 2;
    if (centered(distance).span > fitEdge) low = distance;
    else high = distance;
  }
  const { x, y } = centered(high);
  // Lift the cutaway slightly above the foreground signs on a phone.
  const lift = aspect < 1.12 ? .035 * high * tangent : 0;
  const target = center.addScaledVector(right, x).addScaledVector(up, y - lift);
  return { target, back, distance: high, nearDistance, fov: authored.fov };
}

/** Orbit about the fitted center with the horizon level. The room and
 * its shadow always stay in their authored world coordinates. */
export function roomCameraPosition(
  fit: ReturnType<typeof fitRoomCamera>, zoom: number, rotation: RoomRotation = { x: 0, y: 0 },
): Vector3 {
  const view = new Spherical().setFromVector3(fit.back);
  view.theta -= MathUtils.degToRad(rotation.y);
  view.phi -= MathUtils.degToRad(rotation.x);
  view.radius = Math.max(fit.nearDistance, fit.distance / clampRoomZoom(zoom));
  return new Vector3().setFromSpherical(view).add(fit.target);
}

// Filling a larger CSS box does not grant the GPU a larger pixel budget.
export function roomSurfaceDpr(width: number, height: number, deviceDpr: number, pocket: boolean): number {
  const pixelBudget = pocket ? 650_000 : 1_225_000;
  return Math.min(pocket ? 1.15 : 1.25, deviceDpr, Math.sqrt(pixelBudget / Math.max(1, width * height)));
}
