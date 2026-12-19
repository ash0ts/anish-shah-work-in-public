import { type Object3D, Ray, Raycaster } from "three";

export function resolveRoomRayHit(
  ray: Ray,
  hitTargets: Iterable<Object3D>,
  occluders: Iterable<Object3D>,
  miss: unknown = null,
): unknown {
  const candidates = [...hitTargets, ...occluders];
  if (candidates.length === 0) return null;

  const raycaster = new Raycaster(
    ray.origin.clone(),
    ray.direction.clone(),
    0,
    80,
  );
  const nearest = raycaster.intersectObjects(candidates, true)[0];
  if (!nearest) return miss;
  // Targets may be single meshes or registered prop roots with multiple
  // visible meshes. The nearest surface still wins over everything behind it.
  for (let part: Object3D | null = nearest?.object ?? null; part; part = part.parent) {
    if (part.userData.roomOccluder === true) return null;
    if (part.userData.roomObjectId) return part.userData.roomObjectId;
  }
  return null;
}
