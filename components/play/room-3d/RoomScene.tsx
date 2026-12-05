import { useThree } from "@react-three/fiber";
import type { Mesh, Object3D } from "three";
import { useCallback, useRef, useState } from "react";

import {
  ROOM_OBJECT_IDS,
  type RoomObjectId,
} from "../room-platform/room-types";
import {
  RoomApproachRig,
  type RoomApproachRigHandle,
} from "./RoomApproachRig";
import { RoomInteractionController } from "./RoomInteractionController";
import { DioramaObjects } from "./DioramaObjects";
import type { RoomRotation } from "./room-math";
import type { RoomApproachPoseId } from "./room-approach";
import { ROOM_PALETTE } from "./room-palette";

export type RoomSceneProps = {
  animateEntry?: boolean;
  approachPoseId: RoomApproachPoseId | null;
  focusedId?: RoomObjectId | null;
  onHoverChange?: (id: RoomObjectId | null) => void;
  onInteractionActiveChange?: (active: boolean) => void;
  onSettled?: () => void;
  onAssetsLoaded?: () => void;
  objectIds?: readonly RoomObjectId[];
  onRotationChange: (rotation: RoomRotation) => void;
  onZoomChange: (zoom: number) => void;
  interactionBlocked?: boolean;
  onSelect: (id: RoomObjectId) => void;
  presentation?: "desktop" | "pocket";
  rotation: RoomRotation;
  zoom: number;
  selectedId: RoomObjectId | null;
};

export function RoomScene({
  animateEntry = true,
  approachPoseId,
  focusedId = null,
  onHoverChange,
  onInteractionActiveChange,
  onSettled,
  onAssetsLoaded,
  objectIds = ROOM_OBJECT_IDS,
  onRotationChange,
  onZoomChange,
  interactionBlocked = false,
  onSelect,
  presentation = "desktop",
  rotation,
  zoom,
  selectedId,
}: RoomSceneProps) {
  const { invalidate } = useThree();
  const motionRig = useRef<RoomApproachRigHandle>(null);
  const hitTargets = useRef(new Map<RoomObjectId, Object3D>());
  const occluders = useRef(new Set<Mesh>());
  const [hoveredId, setHoveredId] = useState<RoomObjectId | null>(null);

  const registerHitTarget = useCallback(
    (id: RoomObjectId, root: Object3D | null) => {
      if (root) hitTargets.current.set(id, root);
      else hitTargets.current.delete(id);
      invalidate();
    },
    [invalidate],
  );

  const registerOccluder = useCallback(
    (mesh: Mesh, active: boolean) => {
      if (active) occluders.current.add(mesh);
      else occluders.current.delete(mesh);
      invalidate();
    },
    [invalidate],
  );

  const setHovered = useCallback(
    (id: RoomObjectId | null) => {
      setHoveredId((current) => (current === id ? current : id));
      onHoverChange?.(id);
      invalidate();
    },
    [invalidate, onHoverChange],
  );

  const previewRotation = useCallback((nextRotation: RoomRotation) => {
    motionRig.current?.previewRotation(nextRotation);
  }, []);

  return (
    <>
      <color attach="background" args={[ROOM_PALETTE.backdrop]} />

      <RoomApproachRig
        animateEntry={animateEntry}
        approachPoseId={approachPoseId}
        onSettled={onSettled}
        ref={motionRig}
        rotation={rotation}
      >
        <group
          position={presentation === "pocket" ? [0, -0.8, 0] : [0, -0.55, 0]}
          scale={presentation === "pocket" ? 0.92 : 1}
        >
          <DioramaObjects objectIds={objectIds} focusedId={focusedId} hoveredId={hoveredId}
            selectedId={selectedId} registerHitTarget={registerHitTarget} registerOccluder={registerOccluder} onLoaded={onAssetsLoaded} />
          <RoomInteractionController
            disabled={selectedId !== null || interactionBlocked}
            hitTargets={hitTargets}
            occluders={occluders}
            onHoverChange={setHovered}
            onInteractionActiveChange={onInteractionActiveChange}
            onRotationCommit={onRotationChange}
            onRotationPreview={previewRotation}
            onZoomChange={onZoomChange}
            onSelect={onSelect}
            presentation={presentation}
            rotation={rotation}
            zoom={zoom}
          />
        </group>
      </RoomApproachRig>
    </>
  );
}
