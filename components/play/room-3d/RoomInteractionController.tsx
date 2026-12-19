import { useThree, type ThreeEvent } from "@react-three/fiber";
import { usePathname } from "next/navigation";
import { Ray, type Mesh, type Object3D } from "three";
import {
  type MutableRefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";

import type { RoomObjectId } from "../room-platform/room-types";
import { zoomFromPinch } from "../room-platform/room-view";
import { isRoomObjectId } from "../room-platform/room-registry";
import { detectRoomCapability } from "./room-capability";
import { ROOM_BASIC_MATERIALS } from "./room-materials";
import { FREQUENCIES } from "@/lib/play-side-projects";
import { useAfterDark } from "./AfterDarkContext";
import { ROOM_HOVER_DWELL_MS } from "./room-prop-response";
import { rooftopAt, TOWER } from "./rooftop-layout";
import { resolveRoomRayHit } from "./room-hit-resolution";
import {
  crossedRoomDragThreshold,
  POCKET_ROOM_DRAG_THRESHOLD_PX,
  rotationFromPointerDelta,
  rotationFromPocketPointerDelta,
  type RoomRotation,
} from "./room-math";
import {
  isCompetingRoomPointer,
  isRoomInteractivePointer,
} from "./room-pointer-policy";

type ViewportSnapshot = ReturnType<typeof roomViewportSnapshot>;

type PointerIntent =
  | { kind: "idle" }
  | {
      kind: "pending";
      pointerId: number;
      downObject: RoomObjectId | number | null;
      origin: readonly [number, number];
      viewportAtStart: ViewportSnapshot;
      viewAtStart: RoomRotation;
      zoomAtStart: number;
      captureTarget: Element | null;
    }
  | {
      kind: "dragging";
      pointerId: number;
      origin: readonly [number, number];
      viewportAtStart: ViewportSnapshot;
      viewAtStart: RoomRotation;
      latestView: RoomRotation;
      captureTarget: Element | null;
    };

type RoomInteractionControllerProps = {
  disabled: boolean;
  hitTargets: MutableRefObject<Map<RoomObjectId, Object3D>>;
  occluders: MutableRefObject<Set<Mesh>>;
  onHoverChange: (id: RoomObjectId | null) => void;
  onInteractionActiveChange?: (active: boolean) => void;
  onRotationCommit: (rotation: RoomRotation) => void;
  onRotationPreview: (rotation: RoomRotation) => void;
  onZoomChange: (zoom: number) => void;
  onSelect: (id: RoomObjectId) => void;
  presentation?: "desktop" | "pocket";
  rotation: RoomRotation;
  zoom: number;
};

type TouchPoint = { x: number; y: number; captureTarget: Element | null };
type PinchIntent = "draining" | {
  distance: number;
  zoom: number;
  viewport: ViewportSnapshot;
};

function touchDistance(touches: Map<number, TouchPoint>) {
  const [left, right] = touches.values();
  return left && right ? Math.hypot(right.x - left.x, right.y - left.y) : 0;
}

const SKY = Symbol("sky");
const streets = FREQUENCIES.map(({ signs }) => new Map<RoomObjectId, number>(
  signs.map(({ object }, i) => [object, i]),
));

function resolveTarget(
  ray: Ray,
  hitTargets: MutableRefObject<Map<RoomObjectId, Object3D>>,
  occluders: MutableRefObject<Set<Mesh>>,
  pointer: { x: number; y: number },
  size: { width: number; height: number },
  frequency: number,
) {
  const candidate = resolveRoomRayHit(ray, hitTargets.current.values(), occluders.current.values(), SKY);
  if (candidate === SKY) {
    const slot = rooftopAt(pointer.x, pointer.y, size.width, size.height);
    return slot === TOWER || (slot !== null && FREQUENCIES[frequency].signs[slot]) ? slot : null;
  }
  return isRoomObjectId(candidate) ? candidate : null;
}

function pointerCaptureTarget(event: ThreeEvent<PointerEvent>) {
  const target = event.nativeEvent.currentTarget;
  return target instanceof Element ? target : null;
}

function roomViewportSnapshot() {
  const viewport = window.visualViewport;
  return [
    window.innerWidth,
    window.innerHeight,
    viewport?.scale ?? 1,
    viewport?.width ?? window.innerWidth,
    viewport?.height ?? window.innerHeight,
  ] as const;
}

function roomViewportMatches(snapshot: ViewportSnapshot): boolean {
  // A pointer-up can arrive before React commits the capability change caused
  // by a resize. Compare the live viewport as well as listening for resize so
  // that a gesture can never activate an object across two room projections.
  const current = roomViewportSnapshot();
  return current.every((value, index) => value === snapshot[index]);
}

function roomPresentationStillEligible(presentation: "desktop" | "pocket") {
  const capability = detectRoomCapability();
  if (!capability.eligible) return false;
  return presentation === "pocket"
    ? capability.tier === "pocket"
    : capability.tier === "desktop-fisheye" ||
        capability.tier === "desktop-perspective";
}

export function RoomInteractionController({
  disabled,
  hitTargets,
  occluders,
  onHoverChange,
  onInteractionActiveChange,
  onRotationCommit,
  onRotationPreview,
  onZoomChange,
  onSelect,
  presentation = "desktop",
  rotation,
  zoom,
}: RoomInteractionControllerProps) {
  const { size, invalidate } = useThree();
  const { hand, setHandActive, hover, select, frequency } = useAfterDark();
  const streetForObject = streets[frequency];
  const position = (event: ThreeEvent<PointerEvent>) => ({
    x: event.nativeEvent.offsetX / size.width,
    y: event.nativeEvent.offsetY / size.height,
  });
  const pocket = presentation === "pocket";
  const pathname = usePathname();
  const intent = useRef<PointerIntent>({ kind: "idle" });
  const touches = useRef(new Map<number, TouchPoint>());
  const pinch = useRef<PinchIntent | null>(null);
  const currentView = useRef({ rotation, zoom });
  useLayoutEffect(() => { currentView.current = { rotation, zoom }; }, [rotation, zoom]);
  const previousPathname = useRef(pathname);
  const hoverFrame = useRef<number | null>(null);
  const selectionFrame = useRef<number | null>(null);
  const selectionTimer = useRef<number | null>(null);
  const hoverRay = useRef(new Ray());

  const cancelHoverFrame = useCallback(() => {
    if (hoverFrame.current === null) return;
    cancelAnimationFrame(hoverFrame.current);
    hoverFrame.current = null;
  }, []);

  const cancelPendingSelection = useCallback(() => {
    if (selectionFrame.current !== null) {
      cancelAnimationFrame(selectionFrame.current);
      selectionFrame.current = null;
    }
    if (selectionTimer.current !== null) {
      window.clearTimeout(selectionTimer.current);
      selectionTimer.current = null;
    }
  }, []);

  const dwell = useRef<{ object: RoomObjectId; timer: number } | null>(null);
  const cancelDwell = useCallback(() => {
    if (!dwell.current) return;
    window.clearTimeout(dwell.current.timer);
    dwell.current = null;
  }, []);
  const clearHover = useCallback(() => {
    cancelDwell();
    setHandActive(false);
    hover(null);
    onHoverChange(null);
    invalidate();
  }, [cancelDwell, hover, invalidate, onHoverChange, setHandActive]);

  const queueHover = (event: ThreeEvent<PointerEvent>) => {
    hoverRay.current.copy(event.ray);
    Object.assign(hand.current, position(event));
    if (hoverFrame.current !== null) return;
    hoverFrame.current = requestAnimationFrame(() => {
      hoverFrame.current = null;
      const hit = resolveTarget(hoverRay.current, hitTargets, occluders, hand.current, size, frequency);
      const object = typeof hit === "string" ? hit : null;
      setHandActive(hit === null);
      // A quick pass over a prop only catches the light. A deliberate
      // pause reveals its rooftop, while the lights themselves work at once.
      if (!object || object !== dwell.current?.object) {
        cancelDwell();
        hover(typeof hit === "number" ? hit : null);
        const project = object && streetForObject.get(object);
        if (object && project != null) {
          dwell.current = { object, timer: window.setTimeout(() => hover(project), ROOM_HOVER_DWELL_MS) };
        }
      }
      onHoverChange(object);
      invalidate();
    });
  };

  const cancelGesture = useCallback(
    (restoreView: boolean) => {
      const current = intent.current;
      const activeTouches = [...touches.current];
      touches.current.clear();
      pinch.current = null;
      intent.current = { kind: "idle" };
      cancelHoverFrame();
      cancelPendingSelection();
      if (
        current.kind !== "idle" &&
        current.captureTarget?.hasPointerCapture(current.pointerId)
      ) {
        current.captureTarget.releasePointerCapture(current.pointerId);
      }
      for (const [id, point] of activeTouches) {
        if (point.captureTarget?.hasPointerCapture(id)) point.captureTarget.releasePointerCapture(id);
      }
      if (restoreView && current.kind === "dragging") {
        onRotationPreview(current.viewAtStart);
      }
      onInteractionActiveChange?.(false);
      clearHover();
    },
    [
      cancelHoverFrame,
      cancelPendingSelection,
      clearHover,
      onInteractionActiveChange,
      onRotationPreview,
    ],
  );

  useEffect(() => {
    if (disabled) cancelGesture(false);
  }, [cancelGesture, disabled]);

  useEffect(() => {
    if (previousPathname.current !== pathname) {
      previousPathname.current = pathname;
      cancelGesture(true);
    }
  }, [cancelGesture, pathname]);

  useEffect(() => {
    const cancelForEnvironmentChange = () => cancelGesture(true);
    const handleVisibility = () => {
      if (document.visibilityState !== "visible") cancelGesture(true);
    };

    window.addEventListener("resize", cancelForEnvironmentChange, { passive: true });
    window.visualViewport?.addEventListener("resize", cancelForEnvironmentChange, { passive: true });
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.removeEventListener("resize", cancelForEnvironmentChange);
      window.visualViewport?.removeEventListener("resize", cancelForEnvironmentChange);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [cancelGesture]);

  useEffect(() => () => cancelGesture(false), [cancelGesture]);

  const handlePointerDown = (event: ThreeEvent<PointerEvent>) => {
    cancelPendingSelection();
    const pointer = event.nativeEvent;
    if (pointer.pointerType === "touch" && !disabled && pointer.button === 0 &&
        (pointer.isPrimary || touches.current.size > 0)) {
      const captureTarget = pointerCaptureTarget(event);
      touches.current.set(event.pointerId, { x: pointer.clientX, y: pointer.clientY, captureTarget });
      if (touches.current.size > 1 || pinch.current) {
        const beforePinch = intent.current;
        if (beforePinch.kind === "dragging") onRotationPreview(beforePinch.viewAtStart);
        intent.current = { kind: "idle" };
        cancelHoverFrame();
        clearHover();
        if (touches.current.size === 2 && !pinch.current) {
          pinch.current = { distance: touchDistance(touches.current), zoom, viewport: roomViewportSnapshot() };
          onInteractionActiveChange?.(true);
        } else {
          pinch.current = "draining";
        }
        event.stopPropagation();
        captureTarget?.setPointerCapture(event.pointerId);
        return;
      }
    }
    const activePointerId =
      intent.current.kind === "idle" ? null : intent.current.pointerId;
    if (isCompetingRoomPointer(activePointerId, event.pointerId)) {
      cancelGesture(true);
      return;
    }

    if (
      disabled ||
      !isRoomInteractivePointer(event.nativeEvent.pointerType, true) ||
      !event.nativeEvent.isPrimary ||
      event.nativeEvent.button !== 0
    ) {
      if (intent.current.kind !== "idle") cancelGesture(true);
      return;
    }

    event.stopPropagation();

    if (intent.current.kind !== "idle") {
      cancelGesture(true);
      return;
    }

    const origin = [event.nativeEvent.clientX, event.nativeEvent.clientY] as const;
    const captureTarget = pointerCaptureTarget(event);
    intent.current = {
      kind: "pending",
      pointerId: event.pointerId,
      downObject: resolveTarget(event.ray, hitTargets, occluders, position(event), size, frequency),
      origin,
      viewportAtStart: roomViewportSnapshot(),
      viewAtStart: rotation,
      zoomAtStart: zoom,
      captureTarget,
    };

    captureTarget?.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: ThreeEvent<PointerEvent>) => {
    if (disabled) return;
    const touch = touches.current.get(event.pointerId);
    if (touch) {
      touch.x = event.nativeEvent.clientX;
      touch.y = event.nativeEvent.clientY;
    }
    if (pinch.current) {
      event.stopPropagation();
      const gesture = pinch.current;
      if (touch && gesture !== "draining") {
        if (!roomViewportMatches(gesture.viewport)) cancelGesture(true);
        else onZoomChange(zoomFromPinch(gesture.zoom, gesture.distance, touchDistance(touches.current)));
      }
      return;
    }

    const current = intent.current;
    if (current.kind === "idle") {
      if (isRoomInteractivePointer(event.nativeEvent.pointerType)) {
        queueHover(event);
      }
      return;
    }

    if (
      current.pointerId !== event.pointerId ||
      !isRoomInteractivePointer(event.nativeEvent.pointerType, true) ||
      !roomViewportMatches(current.viewportAtStart)
    ) {
      cancelGesture(true);
      return;
    }

    event.stopPropagation();
    const point = [event.nativeEvent.clientX, event.nativeEvent.clientY] as const;

    if (
      current.kind === "pending" &&
      crossedRoomDragThreshold(
        current.origin,
        point,
        pocket ? POCKET_ROOM_DRAG_THRESHOLD_PX : undefined,
      )
    ) {
      intent.current = {
        kind: "dragging",
        pointerId: current.pointerId,
        origin: current.origin,
        viewportAtStart: current.viewportAtStart,
        viewAtStart: current.viewAtStart,
        latestView: current.viewAtStart,
        captureTarget: current.captureTarget,
      };
      onInteractionActiveChange?.(true);
      clearHover();
    }

    const updated = intent.current;
    if (updated.kind !== "dragging") return;

    const nextView = pocket
      ? rotationFromPocketPointerDelta(
          updated.viewAtStart,
          point[0] - updated.origin[0],
          point[1] - updated.origin[1],
        )
      : rotationFromPointerDelta(
          updated.viewAtStart,
          point[0] - updated.origin[0],
          point[1] - updated.origin[1],
        );
    intent.current = { ...updated, latestView: nextView };
    onRotationPreview(nextView);
  };

  const handlePointerUp = (event: ThreeEvent<PointerEvent>) => {
    const touch = touches.current.get(event.pointerId);
    touches.current.delete(event.pointerId);
    if (pinch.current) {
      event.stopPropagation();
      pinch.current = touches.current.size ? "draining" : null;
      if (touch?.captureTarget?.hasPointerCapture(event.pointerId)) {
        touch.captureTarget.releasePointerCapture(event.pointerId);
      }
      if (!pinch.current) onInteractionActiveChange?.(false);
      return;
    }
    const current = intent.current;
    if (current.kind === "idle") return;
    if (
      current.pointerId !== event.pointerId ||
      !isRoomInteractivePointer(event.nativeEvent.pointerType, true) ||
      !roomViewportMatches(current.viewportAtStart)
    ) {
      cancelGesture(true);
      return;
    }

    event.stopPropagation();
    const captureTarget = current.captureTarget ?? pointerCaptureTarget(event);
    if (captureTarget?.hasPointerCapture(event.pointerId)) {
      captureTarget.releasePointerCapture(event.pointerId);
    }

    const resumeHoverFromRelease = current.kind === "pending";
    let selectedObject: RoomObjectId | number | null = null;
    let selectionViewport: ViewportSnapshot | null = null;
    let selectionView: typeof currentView.current | null = null;
    if (current.kind === "pending") {
      const upObject = resolveTarget(event.ray, hitTargets, occluders, position(event), size, frequency);
      if (current.downObject !== null && current.downObject === upObject &&
          current.zoomAtStart === zoom && current.viewAtStart === rotation) {
        selectedObject = current.downObject;
        selectionViewport = current.viewportAtStart;
        selectionView = currentView.current;
      }
    } else {
      onRotationCommit(current.latestView);
    }

    intent.current = { kind: "idle" };
    onInteractionActiveChange?.(false);
    if (
      resumeHoverFromRelease &&
      isRoomInteractivePointer(event.nativeEvent.pointerType) &&
      event.nativeEvent.pointerType !== "touch"
    ) {
      queueHover(event);
    } else {
      clearHover();
    }

    if (selectedObject !== null && selectionViewport) {
      // Resizing a touch viewport can synthesize a pointer-up immediately
      // before the browser dispatches its resize event. Defer activation so
      // environment cancellation wins, then re-check the live projection
      // before navigating.
      const activate = () => {
        selectionFrame.current = null;
        selectionTimer.current = null;
        if (
          document.visibilityState !== "visible" ||
          currentView.current !== selectionView ||
          !roomViewportMatches(selectionViewport) ||
          !roomPresentationStillEligible(presentation)
        ) {
          return;
        }
        if (typeof selectedObject === "number") select(selectedObject);
        else onSelect(selectedObject);
      };
      if (event.nativeEvent.pointerType === "touch") {
        // A short confirmation window lets mobile browsers finish synthetic
        // pointer cancellation caused by resize/orientation changes before a
        // tap can navigate. It remains well below the room acknowledgement
        // animation and is imperceptible during ordinary selection.
        selectionTimer.current = window.setTimeout(activate, 64);
      } else {
        selectionFrame.current = requestAnimationFrame(activate);
      }
    }
  };

  const handlePointerLeave = () => {
    if (intent.current.kind === "idle") {
      cancelHoverFrame();
      clearHover();
    }
  };

  return (
    <mesh
      onLostPointerCapture={(event) => {
        const current = intent.current;
        if (touches.current.has(event.pointerId) ||
            (current.kind !== "idle" && current.pointerId === event.pointerId)) cancelGesture(true);
      }}
      onPointerCancel={() => cancelGesture(true)}
      onPointerDown={handlePointerDown}
      onPointerLeave={handlePointerLeave}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      material={ROOM_BASIC_MATERIALS.invisible}
      scale={38}
      visible={false}
    >
      <sphereGeometry args={[1, 10, 8]} />
    </mesh>
  );
}
