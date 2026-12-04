"use client";

import { useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { fitRoomCamera, roomCameraPosition, roomSurfaceDpr, type RoomViewProjection } from "./room-camera-framing";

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

/** One camera for rendering and hit testing. Zoom never remounts the lens. */
export function RoomViewCamera({ projection, width, height, zoom }: {
  projection: RoomViewProjection; width: number; height: number; zoom: number;
}) {
  const { camera, invalidate } = useThree();
  const fit = useMemo(() => fitRoomCamera(projection, width, height), [projection, width, height]);
  useLayoutEffect(() => {
    camera.position.copy(roomCameraPosition(fit, zoom));
    camera.lookAt(fit.target);
    camera.updateMatrixWorld();
    invalidate();
  }, [camera, fit, invalidate, zoom]);
  return null;
}
