import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { BufferGeometry, Mesh, MeshBasicMaterial, Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import type { RoomObjectId } from "../room-platform/room-types";
import manifest from "./diorama.generated.json";
import { roomAtlasPlugin } from "./room-atlas";
import { roomFamiliarPose, roomPropResponse, settleRoomPose } from "./room-prop-response";
import { ROOM_SCENE_OBJECTS, type BakedRoomObjectId } from "./room-scene-layout";
import { RigRoomObject } from "./RigRoomObject";
import { useRoomPropResponse } from "./useRoomPropResponse";

type RegisterHit = (id: RoomObjectId, root: Object3D | null) => void;
type RegisterOccluder = (mesh: Mesh, active: boolean) => void;

function Proxy({ id, position, size, registerHit, registerOccluder }: {
  id?: RoomObjectId; position: [number, number, number]; size: [number, number, number];
  registerHit?: RegisterHit; registerOccluder?: RegisterOccluder;
}) {
  const current = useRef<Mesh | null>(null);
  const connect = useCallback((mesh: Mesh | null) => {
    if (current.current) registerOccluder?.(current.current, false);
    current.current = mesh;
    if (id) {
      if (mesh) mesh.userData.roomObjectId = id;
      registerHit?.(id, mesh);
    } else if (mesh) {
      mesh.userData.roomOccluder = true;
      registerOccluder?.(mesh, true);
    }
  }, [id, registerHit, registerOccluder]);
  return <mesh ref={connect} position={position} visible={false}>
    <boxGeometry args={size} />
    <meshBasicMaterial colorWrite={false} depthWrite={false} />
  </mesh>;
}

// The GLB shares a single unlit atlas. Tint only a prop's own material and
// keep the cached geometry, vertex lighting and texture untouched.
function prepareProp(source: Object3D, id: BakedRoomObjectId) {
  type AtlasMesh = Mesh<BufferGeometry, MeshBasicMaterial>;
  const object = source.clone(true);
  const body = object.getObjectByName(`body__${id}`) as AtlasMesh;
  const moving = object.getObjectByName(`motion__${id}`)!;
  const surface = moving.getObjectByName(`surface__${id}`) as AtlasMesh;
  const base = moving.position.clone();
  const ink = body.material.clone();
  body.material = ink;
  const screen = id === "watch" || id === "play" || id === "move";
  const strokes = screen ? ink.clone() : ink;
  surface.material = strokes;
  if (screen) {
    strokes.transparent = true;
    strokes.depthWrite = false;
    strokes.forceSinglePass = true;
  }
  function apply(progress: number, light: number) {
    ink.color.setRGB(1 + light * .48, 1 + light * .27, 1 + light * .08);
    const pose = roomPropResponse(id, progress);
    moving.position.y = base.y + pose.offsetY;
    moving.position.z = base.z + pose.offsetZ;
    moving.rotation.y = pose.yaw;
    moving.visible = pose.visible;
    if (screen) {
      strokes.color.copy(ink.color);
      strokes.opacity = Math.min(1, progress * 2.25);
    }
  }
  return {
    object, apply,
    dispose() {
      ink.dispose();
      if (screen) strokes.dispose();
    },
  };
}

function DioramaProp({ source, id, active, selected, registerHit }: {
  source: Object3D; id: BakedRoomObjectId; active: boolean; selected: boolean; registerHit: RegisterHit;
}) {
  const prop = useMemo(() => prepareProp(source, id), [source, id]);
  useEffect(() => () => prop.dispose(), [prop]);
  useRoomPropResponse(id, active, selected, prop.apply);
  const layout = manifest.props[id];
  const attachProp = useCallback((root: Object3D | null) => {
    if (id !== "travel") return;
    // The globe's box covered the visible Music player through the empty
    // space around its stand. Pick against its rendered silhouette instead.
    if (root) root.userData.roomObjectId = id;
    registerHit(id, root);
  }, [id, registerHit]);
  return <>
    <primitive ref={attachProp} object={prop.object} dispose={null} />
    {id !== "travel" && <group position={layout.position as [number, number, number]} rotation={[0, layout.rotation, 0]} scale={layout.scale}>
      <Proxy id={id} position={layout.hit as [number, number, number]} size={layout.size as [number, number, number]} registerHit={registerHit} />
    </group>}
  </>;
}

function DioramaFamiliar({ source, attentionId }: { source: Object3D; attentionId: RoomObjectId | null }) {
  const { invalidate } = useThree();
  const object = useMemo(() => source.clone(true), [source]);
  const rootRef = useRef<Object3D>(null);
  const target = roomFamiliarPose(attentionId
    ? ROOM_SCENE_OBJECTS[attentionId].layout.position[0] - manifest.familiar.position[0] : null);
  useEffect(() => { invalidate(); }, [attentionId, invalidate]);
  useFrame((_, delta) => {
    const root = rootRef.current;
    if (!root) return;
    root.rotation.y = settleRoomPose(root.rotation.y, target.yaw, delta);
    root.rotation.z = settleRoomPose(root.rotation.z, target.roll, delta);
    if (root.rotation.y !== target.yaw || root.rotation.z !== target.roll) invalidate();
  }, -2);
  return <primitive ref={rootRef} object={object} dispose={null} />;
}

/** One shared, first-party GLB; all decoder bytes are bundled locally. */
export function DioramaObjects({ objectIds, focusedId, hoveredId, selectedId, registerHitTarget, registerOccluder, onLoaded }: {
  objectIds: readonly RoomObjectId[]; focusedId: RoomObjectId | null; hoveredId: RoomObjectId | null;
  selectedId: RoomObjectId | null; registerHitTarget: RegisterHit; registerOccluder: RegisterOccluder; onLoaded?: () => void;
}) {
  const { scene } = useLoader(GLTFLoader, manifest.assetPath, loader => loader.setMeshoptDecoder(MeshoptDecoder).register(roomAtlasPlugin));
  const shell = useMemo(() => scene.getObjectByName("room-shell")!.clone(), [scene]);
  useEffect(() => { onLoaded?.(); }, [scene, onLoaded]);
  return <>
    <primitive object={shell} dispose={null} />
    <DioramaFamiliar source={scene.getObjectByName("room-familiar")!} attentionId={selectedId ?? hoveredId ?? focusedId} />
    {manifest.occluders.map((occluder, index) => <Proxy key={index}
      position={occluder.position as [number, number, number]}
      size={occluder.size as [number, number, number]} registerOccluder={registerOccluder} />)}
    {objectIds.map(id => id === "rig"
      ? <RigRoomObject key={id} active={focusedId === id || hoveredId === id} selected={selectedId === id} registerHit={registerHitTarget} />
      : <DioramaProp key={id} id={id} source={scene.getObjectByName(`OBJ__${id}`)!}
      active={focusedId === id || hoveredId === id} selected={selectedId === id} registerHit={registerHitTarget} />)}
  </>;
}
