"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { forwardRef, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { fitRoomCamera, roomCameraPosition, roomSurfaceDpr, type RoomViewProjection } from "./room-camera-framing";
import { MathUtils, Vector3 } from "three";
import { ROOM_APPROACH_DURATION_MS } from "../room-platform/room-view";
import { roomApproachEase, roomApproachPoint, type RoomApproachPoseId } from "./room-approach";
import type { RoomRotation } from "./room-math";

type Surface = { width: number; height: number; dpr: number };

/** Observe layout, not CSS transforms, and cap the buffer before allocating it. */
export function useRoomSurface(pocket: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [surface, setSurface] = useState<Surface | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = element;
      if (!width || !height) return;
      const dpr = roomSurfaceDpr(width, height, window.devicePixelRatio || 1, pocket);
      setSurface((previous) => previous?.width === width && previous.height === height && previous.dpr === dpr
        ? previous : { width, height, dpr });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener("resize", measure, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [pocket]);
  return { ref, surface };
}

export type RoomViewCameraHandle = {
  previewRotation(rotation: RoomRotation): void;
};

type CameraProps = {
  projection: RoomViewProjection;
  zoom: number;
  rotation: RoomRotation;
  approachPoseId: RoomApproachPoseId | null;
  onSettled?: () => void;
};

// The portal, perspective lens and raycaster all share this same camera.
// Drag targets live in refs so pointer movement never rerenders the room.
export const RoomViewCamera = forwardRef<RoomViewCameraHandle, CameraProps>(
  function RoomViewCamera({ projection, zoom, rotation, approachPoseId, onSettled }, ref) {
    const { camera, invalidate, size: { width, height } } = useThree();
    const fit = useMemo(() => fitRoomCamera(projection, width, height), [projection, width, height]);
    const desired = useRef(rotation);
    const displayed = useRef({ ...rotation });
    const approach = useRef({
      from: new Vector3(), to: new Vector3(), offset: new Vector3(), started: 0, active: false, fromWeight: 0, weight: 0,
    });
    const moving = useRef(true);
    const look = useMemo(() => new Vector3(), []);

    useImperativeHandle(ref, () => ({
      previewRotation(next) {
        desired.current = next;
        moving.current = true;
        invalidate();
      },
    }), [invalidate]);

    useLayoutEffect(() => {
      desired.current = rotation;
      moving.current = true;
      invalidate();
    }, [rotation, zoom, fit, invalidate]);

    useLayoutEffect(() => {
      const motion = approach.current;
      motion.from.copy(motion.offset);
      motion.fromWeight = motion.weight;
      motion.to.set(0, 0, 0);
      if (approachPoseId) {
        motion.to.copy(roomApproachPoint(approachPoseId, projection === "pocket-perspective"))
          .sub(fit.target);
      }
      motion.started = performance.now();
      motion.active = !motion.from.equals(motion.to) || motion.weight !== (approachPoseId ? 1 : 0);
      moving.current = true;
      invalidate();
    }, [approachPoseId, projection, fit, invalidate]);

    useFrame((_, delta) => {
      if (!moving.current) return;
      const angle = displayed.current;
      const goal = desired.current;
      for (const axis of ["x", "y"] as const) {
        angle[axis] = MathUtils.damp(angle[axis], goal[axis], 34, Math.min(.05, delta));
        if (Math.abs(angle[axis] - goal[axis]) < .025) angle[axis] = goal[axis];
      }
      const motion = approach.current;
      if (motion.active) {
        const fraction = (performance.now() - motion.started) / ROOM_APPROACH_DURATION_MS;
        const t = roomApproachEase(fraction);
        motion.offset.lerpVectors(motion.from, motion.to, t);
        motion.weight = MathUtils.lerp(motion.fromWeight, approachPoseId ? 1 : 0, t);
        motion.active = fraction < 1;
      }

      camera.position.copy(roomCameraPosition(fit, zoom, angle));
      // Truck a little toward the hardware and turn the lens the rest of
      // the way. Aim and position follow the same curve in both directions.
      look.copy(fit.target).addScaledVector(motion.offset, .32);
      camera.position.lerp(fit.target, .085 * motion.weight).addScaledVector(motion.offset, .085);
      camera.lookAt(look);
      camera.updateMatrixWorld();
      moving.current = motion.active || angle.x !== goal.x || angle.y !== goal.y;
      if (!moving.current && onSettled) queueMicrotask(onSettled);
      // The cube camera consumes this matrix on its next demand frame.
      invalidate();
    }, -3);
    return null;
  },
);
