import { useFrame } from "@react-three/fiber";
import { useCallback, useMemo, useRef } from "react";
import { BufferGeometry, Float32BufferAttribute, Sphere, Vector3, type Mesh, type MeshBasicMaterial } from "three";
import type { RoomObjectId } from "../room-platform/room-types";
import { buildRigRoomMesh } from "./rig-room-model";
import { ROOM_SCENE_OBJECTS } from "./room-scene-layout";
import { useRoomPropResponse } from "./useRoomPropResponse";

export function RigRoomObject({ active, selected, registerHit }: {
  active: boolean; selected: boolean; registerHit: (id: RoomObjectId, mesh: Mesh | null) => void;
}) {
  const material = useRef<MeshBasicMaterial>(null);
  const previous = useRef(0);
  const layout = ROOM_SCENE_OBJECTS.rig.layout;
  const geometry = useMemo(() => {
    const buffer = new BufferGeometry();
    // The tested layout box contains every vertex. Use its enclosing sphere
    // for coarse culling and retain the full triangle mesh for picking.
    buffer.boundingSphere = new Sphere(new Vector3(...layout.hit), Math.hypot(...layout.size) / 2);
    return buffer;
  }, [layout]);
  const lights = useRef<{ index: number; r: number; g: number; b: number }[]>([]);
  // Build once on the first demand frame, outside the GLB mount and before
  // prop lighting (-2), shader preparation or either camera's first draw.
  useFrame(() => {
    if (geometry.hasAttribute("position")) return;
    const mesh = buildRigRoomMesh();
    geometry.setAttribute("position", new Float32BufferAttribute(mesh.positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(mesh.colors, 3));
    lights.current = mesh.indicators.map(index => ({
      index, r: mesh.colors[3*index], g: mesh.colors[3*index+1], b: mesh.colors[3*index+2],
    }));
  }, -3);
  const connect = useCallback((mesh: Mesh | null) => {
    if(mesh) mesh.userData.roomObjectId = "rig";
    registerHit("rig", mesh);
  }, [registerHit]);
  useRoomPropResponse("rig", active, selected, (progress, light) => {
    material.current?.color.setRGB(1 + light * .48, 1 + light * .27, 1 + light * .08);
    const intensity = light + progress * 1.4;
    if (previous.current === intensity) return;
    previous.current = intensity;
    const color = geometry.getAttribute("color");
    for (const { index, r, g, b } of lights.current) {
      color.setXYZ(index, r + intensity, g + .7 * intensity, b + progress * .28);
    }
    color.needsUpdate = true;
  });
  return <group name="OBJ__rig" position={[...layout.position]} rotation={[0,layout.rotation,0]}>
    {/* Only visible hardware can win the ray. The empty space between
          the guitars and board must not cover the Music player behind it. */}
    <mesh ref={connect} name="body__rig" geometry={geometry}><meshBasicMaterial ref={material} vertexColors toneMapped={false} /></mesh>
  </group>;
}
