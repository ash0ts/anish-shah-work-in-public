import { useCallback, useMemo, useRef } from "react";
import { BufferGeometry, Float32BufferAttribute, type Mesh, type MeshBasicMaterial } from "three";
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
  const { geometry, lights } = useMemo(() => {
    const mesh = buildRigRoomMesh();
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(mesh.positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(mesh.colors, 3));
    geometry.computeBoundingSphere();
    const lights = mesh.indicators.map(index => ({
      index, r: mesh.colors[3*index], g: mesh.colors[3*index+1], b: mesh.colors[3*index+2],
    }));
    return { geometry, lights };
  }, []);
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
    for (const { index, r, g, b } of lights) {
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
