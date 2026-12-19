"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  Component,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import { ROOM_OBJECT_BY_ID } from "../room-platform/room-registry";
import type { RoomObjectId } from "../room-platform/room-types";
import { ROOM_PALETTE } from "./room-palette";
import { ROOM_CAMERA_FRAMING } from "./room-camera-framing";
import { useRoomSurface } from "./RoomViewCamera";
import type { SkylineStartup } from "./after-dark-city";
import { RoomScene } from "./RoomScene";
import type { RoomRotation } from "./room-math";
import { linkPocketRoomPrograms, pocketDrawFence } from "./room-program-handoff";
import { PocketPreparation, prepareRoomFrame, type RoomPreparation } from "./room-preparation";
import styles from "./RoomStage.module.css";

const pocketGraphics = {
  alpha: false,
  antialias: true,
  depth: true,
  failIfMajorPerformanceCaveat: true,
  powerPreference: "low-power",
  stencil: false,
} as const;

// Acquire the visible canvas's context at attachment. Fiber configures the
// renderer after measuring its container, using this same context. Three
// requests an alpha channel even when the renderer clears to opaque black.
function attachPocketCanvas(canvas: HTMLCanvasElement | null) {
  if (!canvas) return;
  const context = canvas.getContext("webgl2", { ...pocketGraphics, alpha: true });
  if (!context || context.isContextLost()) {
    throw new Error("The Pocket Room could not acquire its WebGL2 context.");
  }
}

export type PocketRoomStageProps = {
  className?: string;
  focusedId?: RoomObjectId | null;
  onContextLoss: () => void;
  onHoverChange?: (id: RoomObjectId | null) => void;
  onPerformanceMiss?: () => void;
  onReady?: () => void;
  objectIds?: readonly RoomObjectId[];
  onRotationChange: (rotation: RoomRotation) => void;
  onZoomChange: (zoom: number) => void;
  controlsBlocked: boolean;
  onSelect: (id: RoomObjectId) => void;
  rotation: RoomRotation;
  zoom: number;
  selectedId: RoomObjectId | null;
};

class PocketStageBoundary extends Component<
  { children: ReactNode; onFailure: () => void },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onFailure();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function ContextAndFrameMonitor({
  interactionActive,
  interactionEpoch,
  onContextLoss,
  onPerformanceMiss,
  onStable,
  performanceArmedAt,
  skylineStartupRef,
}: {
  interactionActive: { current: boolean };
  interactionEpoch: { current: number };
  onContextLoss: () => void;
  onPerformanceMiss: () => void;
  onStable: () => void;
  performanceArmedAt: { current: number };
  skylineStartupRef: SkylineStartup;
}) {
  const { gl, invalidate } = useThree();
  const preparation = useContext(PocketPreparation);
  const frames = useRef(0);
  const consecutiveMisses = useRef(0);
  const observedInteractionEpoch = useRef(0);
  const stableSent = useRef(false);
  const performanceTripped = useRef(false);
  const shaderLinksReady = useRef<(() => boolean) | null>(null);
  const drewScene = useRef(false);
  const pendingDraw = useRef<ReturnType<typeof pocketDrawFence>>(null);

  useEffect(() => {
    const canvas = gl.domElement;
    const handleContextLoss = (event: Event) => {
      event.preventDefault();
      onContextLoss();
    };
    canvas.addEventListener("webglcontextlost", handleContextLoss, { once: true });
    invalidate();
    return () => {
      canvas.removeEventListener("webglcontextlost", handleContextLoss);
      pendingDraw.current?.dispose();
      pendingDraw.current = null;
    };
  }, [gl, invalidate, onContextLoss]);

  useFrame(({ gl, scene, camera }, rawDelta) => {
    if (document.visibilityState !== "visible" || performanceTripped.current) {
      return;
    }

    if (pendingDraw.current) {
      try {
        if (!pendingDraw.current.ready()) {
          invalidate();
          return;
        }
      } catch {
        queueMicrotask(onContextLoss);
        return;
      }
      pendingDraw.current.dispose();
      pendingDraw.current = null;
      if (frames.current === 2) {
        stableSent.current = true;
        queueMicrotask(onStable);
        return;
      }
    }

    if (!drewScene.current || preparation?.size) {
      try {
        if (preparation && prepareRoomFrame(preparation)) {
          invalidate();
          return;
        }
        if (skylineStartupRef.current) {
          if (skylineStartupRef.current.next().done) skylineStartupRef.current = null;
          invalidate();
          return;
        }
        if (!shaderLinksReady.current) {
          shaderLinksReady.current = linkPocketRoomPrograms(gl, scene, camera);
          invalidate();
          return;
        }
        if (!shaderLinksReady.current()) {
          invalidate();
          return;
        }
      } catch {
        queueMicrotask(onContextLoss);
        return;
      }
      shaderLinksReady.current = null;
      drewScene.current = true;
    }

    gl.render(scene, camera);
    frames.current += 1;
    const duration = rawDelta * 1_000;
    if (!interactionActive.current) {
      consecutiveMisses.current = 0;
    } else if (observedInteractionEpoch.current !== interactionEpoch.current) {
      // A demand-rendered scene can report the whole idle interval as the
      // first delta after a gesture begins. Ignore that one inherited sample,
      // then measure every rendered frame in this interaction.
      observedInteractionEpoch.current = interactionEpoch.current;
      consecutiveMisses.current = 0;
    } else if (performance.now() < performanceArmedAt.current) {
      consecutiveMisses.current = 0;
    } else if (frames.current > 4) {
      consecutiveMisses.current =
        duration > 33 ? consecutiveMisses.current + 1 : 0;
    }

    if (!stableSent.current) {
      // Submission isn't completion. Keep the poster and probe in place
      // while each initial frame finishes, especially on shared GPUs.
      pendingDraw.current = pocketDrawFence(gl.getContext());
      if (frames.current < 2 || pendingDraw.current) invalidate();
      else {
        stableSent.current = true;
        queueMicrotask(onStable);
      }
    }

    if (consecutiveMisses.current >= 3) {
      performanceTripped.current = true;
      queueMicrotask(onPerformanceMiss);
    }
  }, 1);

  return null;
}

export function PocketRoomStage({
  className,
  focusedId = null,
  onContextLoss,
  onHoverChange,
  onPerformanceMiss = onContextLoss,
  onReady,
  objectIds,
  onRotationChange,
  onZoomChange,
  controlsBlocked,
  onSelect,
  rotation,
  zoom,
  selectedId,
}: PocketRoomStageProps) {
  const [failed, setFailed] = useState(false);
  const [preparation] = useState<RoomPreparation>(() => new Set());
  const { ref: surfaceRef, surface } = useRoomSurface(true);
  const [hoveredId, setHoveredId] = useState<RoomObjectId | null>(null);
  const frameStable = useRef(false);
  const sceneSettled = useRef(false);
  const authoredEntryElapsed = useRef(false);
  const interactionActive = useRef(false);
  const interactionEpoch = useRef(0);
  const readySent = useRef(false);
  const skylineStartupRef = useRef<SkylineStartup["current"]>(null);
  const performanceArmedAt = useRef(Number.POSITIVE_INFINITY);
  const approachPoseId = selectedId
    ? ROOM_OBJECT_BY_ID[selectedId].approachPoseId
    : null;

  const fail = useCallback(() => {
    setFailed(true);
    onContextLoss();
  }, [onContextLoss]);

  const reportReady = useCallback(() => {
    if (
      readySent.current ||
      !frameStable.current ||
      !sceneSettled.current ||
      !authoredEntryElapsed.current
    ) {
      return;
    }
    readySent.current = true;
    // Startup compilation and the poster-to-room handoff are not evidence of
    // sustained interaction cost. Arm only after both the frame and authored
    // scene motion are stable, with time for the visitor to begin manipulating.
    performanceArmedAt.current = performance.now() + 1_000;
    onReady?.();
  }, [onReady]);

  const handleStable = useCallback(() => {
    frameStable.current = true;
    reportReady();
  }, [reportReady]);

  const handleSettled = useCallback(() => {
    sceneSettled.current = true;
    reportReady();
  }, [reportReady]);

  useEffect(() => {
    // The camera normally reports its own settled view. Demand-mode
    // rendering must not leave the poster up forever if a platform drops one
    // of those final invalidations, though. The entry has a minimum authored
    // beat and a bounded fallback that both sit inside the 650ms shell handoff.
    const minimumBeat = window.setTimeout(() => {
      authoredEntryElapsed.current = true;
      reportReady();
    }, 450);
    const settleFallback = window.setTimeout(() => {
      sceneSettled.current = true;
      reportReady();
    }, 520);

    return () => {
      window.clearTimeout(minimumBeat);
      window.clearTimeout(settleFallback);
    };
  }, [reportReady]);

  const handleHover = useCallback(
    (id: RoomObjectId | null) => {
      setHoveredId(id);
      onHoverChange?.(id);
    },
    [onHoverChange],
  );

  const handleInteractionActiveChange = useCallback((active: boolean) => {
    interactionActive.current = active;
    if (active) interactionEpoch.current += 1;
  }, []);

  if (failed) return null;

  return (
    <PocketStageBoundary onFailure={fail}>
      <div
        aria-hidden="true"
        className={[styles.stage, styles.pocketStage, hoveredId ? styles.hasHover : "", className]
          .filter(Boolean)
          .join(" ")}
        data-projection="pocket-perspective"
        data-room-hovered-object={hoveredId ?? undefined}
        data-room-pocket-stage
        data-room-poster-stage
        ref={surfaceRef}
      >
        {surface ? <Canvas
          ref={attachPocketCanvas}
          aria-hidden="true"
          camera={{
            far: 110,
            fov: ROOM_CAMERA_FRAMING.pocket.fov,
            near: 0.1,
            position: [...ROOM_CAMERA_FRAMING.pocket.position],
          }}
          dpr={surface.dpr}
          frameloop="demand"
          // Size the drawing buffer from layout, not the animated hardware
          // transform. Reallocating a live WebGL buffer can stall the GPU.
          resize={{ offsetSize: true }}
          gl={pocketGraphics}
          onCreated={({ camera, gl }) => {
            gl.domElement.setAttribute("aria-hidden", "true");
            gl.domElement.setAttribute("role", "presentation");
            gl.domElement.tabIndex = -1;
            camera.lookAt(...ROOM_CAMERA_FRAMING.pocket.target);
            camera.updateMatrixWorld();
            gl.setClearColor(ROOM_PALETTE.backdrop, 1);
          }}
          role="presentation"
          tabIndex={-1}
        >
          <PocketPreparation.Provider value={preparation}>
            <ContextAndFrameMonitor
              interactionActive={interactionActive}
              interactionEpoch={interactionEpoch}
              onContextLoss={fail}
              onPerformanceMiss={onPerformanceMiss}
              onStable={handleStable}
              performanceArmedAt={performanceArmedAt}
              skylineStartupRef={skylineStartupRef}
            />
            <RoomScene
              interactionBlocked={controlsBlocked}
              projection="pocket-perspective"
              skylineStartupRef={skylineStartupRef}
              approachPoseId={approachPoseId}
              focusedId={focusedId}
              onHoverChange={handleHover}
              onInteractionActiveChange={handleInteractionActiveChange}
              onRotationChange={onRotationChange}
              onZoomChange={onZoomChange}
              objectIds={objectIds}
              onSelect={onSelect}
              onSettled={handleSettled}
              presentation="pocket"
              rotation={rotation}
              zoom={zoom}
              selectedId={selectedId}
            />
          </PocketPreparation.Provider>
        </Canvas> : null}
      </div>
    </PocketStageBoundary>
  );
}
