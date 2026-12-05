"use client";

import { animate } from "animejs";
import {
  Component,
  lazy,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { SITE_COPY } from "@/lib/copy";
import type { RoomCapabilityResult } from "../room-3d/room-capability";
import { adjacentPocketRoomRotation } from "../room-3d/room-math";
import { ROOM_OBJECTS } from "./room-registry";
import { RoomControls, type RoomDirection, type RoomPanel } from "./RoomControls";
import { useRoomExperience } from "./RoomExperienceProvider";
import { stepRoomZoom } from "./room-view";
import styles from "./RoomRuntime.module.css";

const LazyRoomStage = lazy(() =>
  import("../room-3d/RoomStage").then((module) => ({
    default: module.RoomStage,
  })),
);

const LazyPocketRoomStage = lazy(() =>
  import("../room-3d/PocketRoomStage").then((module) => ({
    default: module.PocketRoomStage,
  })),
);

const LazyRevealSimulationControl = lazy(() =>
  import("./RevealSimulationControl").then((module) => ({
    default: module.RevealSimulationControl,
  })),
);

type PocketEntryPhase = "opening" | "placing" | "ready";
const checkingCapability: RoomCapabilityResult = { eligible: false, tier: "static", reasons: ["checking"] };

class RoomRuntimeBoundary extends Component<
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

export function RoomRuntime({ runtimeId }: { runtimeId: number }) {
  const room = useRoomExperience();
  const notifyRuntimeMounted = room.notifyRuntimeMounted;
  const setRoomFallback = room.setFallback;
  const runtimeRef = useRef<HTMLElement>(null);
  const activeCanvasTouchPointer = useRef<number | null>(null);
  const blockedRetargetedClick = useRef<{
    expiresAt: number;
  } | null>(null);
  const capability = room.capability ?? checkingCapability;
  const [readyCapability, setReadyCapability] =
    useState<RoomCapabilityResult | null>(null);
  const [pocketEntryPhase, setPocketEntryPhase] =
    useState<PocketEntryPhase>("opening");
  const [panel, setPanel] = useState<RoomPanel>(null);
  const pocket = capability.tier === "pocket";
  const stageReady = capability.eligible && readyCapability === capability;
  const ready = stageReady && (!pocket || pocketEntryPhase === "ready");
  const returning = room.phase === "returning";
  const presenting = room.objectRouteActive && !returning;
  const blocked = presenting || returning;
  const activePanel = ready && !blocked ? panel : null;
  if (panel !== activePanel) setPanel(activePanel);
  const markReady = useCallback(() => {
    if (capability.eligible) setReadyCapability(capability);
  }, [capability]);
  const reportContextLoss = useCallback(
    () => setRoomFallback(runtimeId, "webgl-context-lost"),
    [runtimeId, setRoomFallback],
  );
  const reportRuntimeFailure = useCallback(
    () => setRoomFallback(runtimeId, "room-runtime-failed"),
    [runtimeId, setRoomFallback],
  );
  const reportPocketPerformanceMiss = useCallback(
    () => setRoomFallback(runtimeId, "pocket-performance-budget"),
    [runtimeId, setRoomFallback],
  );

  useEffect(() => {
    // Keep the server-rendered poster and object links usable until the real
    // scene is stable. Do not replace them with another late loading image.
    notifyRuntimeMounted(runtimeId, ready);
  }, [notifyRuntimeMounted, ready, runtimeId]);

  useEffect(() => {
    const blockInterruptedCanvasTouch = () => {
      if (activeCanvasTouchPointer.current === null) return;
      activeCanvasTouchPointer.current = null;
      blockedRetargetedClick.current = {
        expiresAt: performance.now() + 1_000,
      };
    };

    window.addEventListener("resize", blockInterruptedCanvasTouch, {
      passive: true,
    });
    window.visualViewport?.addEventListener(
      "resize",
      blockInterruptedCanvasTouch,
      { passive: true },
    );
    return () => {
      window.removeEventListener("resize", blockInterruptedCanvasTouch);
      window.visualViewport?.removeEventListener(
        "resize",
        blockInterruptedCanvasTouch,
      );
    };
  }, []);

  useEffect(() => {
    if (capability.tier !== "pocket") return;
    const runtime = runtimeRef.current;
    const stage = runtime?.querySelector<HTMLElement>("[data-room-stage-shell]");
    if (!runtime || !stage) return;

    let cancelled = false;
    setPocketEntryPhase("opening");
    const opening = animate(stage, {
      opacity: [0.68, 1],
      rotateX: ["12deg", "0deg"],
      scale: [0.82, 1],
      translateY: ["12svh", 0],
      duration: 520,
      ease: "out(4)",
    });
    const placingTimer = window.setTimeout(() => {
      if (!cancelled) setPocketEntryPhase("placing");
    }, 160);

    return () => {
      cancelled = true;
      window.clearTimeout(placingTimer);
      opening.cancel();
    };
  }, [capability]);

  useEffect(() => {
    if (!pocket || !stageReady) return;
    const frame = requestAnimationFrame(() => setPocketEntryPhase("ready"));
    return () => cancelAnimationFrame(frame);
  }, [pocket, stageReady]);

  const nudgeView = (direction: RoomDirection) => {
    if (direction === "left" || direction === "right") {
      const step = direction === "left" ? -1 : 1;
      room.rotate(pocket
        ? adjacentPocketRoomRotation(room.rotation, step)
        : { ...room.rotation, y: room.rotation.y + step * 4 });
    } else {
      room.rotate({ ...room.rotation, x: room.rotation.x + (direction === "up" ? -4 : 4) });
    }
  };
  const handleCameraKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey) return;
    switch (event.key) {
      case "+":
      case "=": room.setZoom(stepRoomZoom(room.zoom, 1)); break;
      case "-": room.setZoom(stepRoomZoom(room.zoom, -1)); break;
      case "0": room.resetView(); break;
      case "ArrowLeft": nudgeView("left"); break;
      case "ArrowRight": nudgeView("right"); break;
      case "ArrowUp": nudgeView("up"); break;
      case "ArrowDown": nudgeView("down"); break;
      default: return;
    }
    event.preventDefault();
  };
  const bootStatus = pocket
    ? pocketEntryPhase === "opening"
      ? SITE_COPY.play["pocket-stage-opening"]
      : pocketEntryPhase === "placing"
        ? SITE_COPY.play["pocket-stage-placing"]
        : SITE_COPY.play["pocket-stage-ready"]
    : ready
      ? SITE_COPY.play["pocket-stage-ready"]
      : capability.reasons.includes("checking")
        ? SITE_COPY.play["room-opening-status"]
        : SITE_COPY.play["pocket-stage-placing"];

  const trackCanvasTouch = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType !== "touch" || !event.isPrimary) return;
    if (event.target instanceof HTMLCanvasElement) {
      activeCanvasTouchPointer.current = event.pointerId;
      return;
    }

    // Pointer IDs can be reused. A real new touch on a semantic control must
    // never inherit suppression from an earlier interrupted Canvas gesture.
    if (blockedRetargetedClick.current) {
      blockedRetargetedClick.current = null;
    }
  };

  const finishCanvasTouch = (event: ReactPointerEvent<HTMLElement>) => {
    if (activeCanvasTouchPointer.current === event.pointerId) {
      activeCanvasTouchPointer.current = null;
    }
  };

  const suppressRetargetedCanvasClick = (
    event: ReactMouseEvent<HTMLElement>,
  ) => {
    const pointerEvent = event.nativeEvent as PointerEvent;
    const blocked = blockedRetargetedClick.current;
    if (
      !blocked ||
      performance.now() > blocked.expiresAt ||
      pointerEvent.pointerType !== "touch"
    ) {
      if (blocked && performance.now() > blocked.expiresAt) {
        blockedRetargetedClick.current = null;
      }
      return;
    }

    // Chromium can retarget a touch to the semantic dock when a resize removes
    // the Canvas between pointer-down and pointer-up, then synthesize a click
    // on that newly exposed button. Discard only that interrupted pointer.
    blockedRetargetedClick.current = null;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <section
      aria-busy={returning || undefined}
      aria-label="Interactive room"
      className={styles.runtime}
      id="room-main"
      tabIndex={-1}
      data-room-ready={ready ? "true" : "false"}
      data-pocket-entry-phase={pocket ? pocketEntryPhase : undefined}
      data-room-presentation-tier={capability.tier}
      data-room-zoom={room.zoom.toFixed(2)}
      data-room-turn={room.rotation.y}
      data-room-tilt={room.rotation.x}
      data-room-runtime
      data-room-transition-phase={room.phase}
      data-presenting={presenting}
      data-returning={returning || undefined}
      aria-hidden={blocked || !ready || undefined}
      inert={blocked || !ready}
      onClickCapture={suppressRetargetedCanvasClick}
      onPointerCancelCapture={finishCanvasTouch}
      onPointerDownCapture={trackCanvasTouch}
      onPointerUpCapture={finishCanvasTouch}
      ref={runtimeRef}
      role="main"
    >
      <p
        aria-atomic="true"
        aria-live="polite"
        className={styles.announcer}
        data-room-runtime-announcer
        role="status"
      >
        {room.statusMessage}
      </p>
      <div className={styles.runtimeBar}>
        <h1>
          {SITE_COPY.play[pocket ? "room-pocket-title" : "intro-title"]}
        </h1>
        <small className={styles.announcer} data-room-boot-status>{bootStatus}</small>
        {/* The optional reveal owns its own modal and return focus. Nesting it
            in View would keep its portal outside the interactive top layer. */}
        {room.simulationEnabled ? (
          <Suspense fallback={null}>
            <LazyRevealSimulationControl className={styles.simulationButton} />
          </Suspense>
        ) : null}
      </div>

      <div aria-label={SITE_COPY.play["room-camera-label"]} className={styles.stageSlot}
        data-room-stage-shell onKeyDown={handleCameraKey} role="group" tabIndex={0}>
        {capability.eligible ? (
          <RoomRuntimeBoundary onFailure={reportRuntimeFailure}>
            <Suspense fallback={null}>
              {pocket ? (
                <LazyPocketRoomStage
                  controlsBlocked={activePanel !== null}
                  focusedId={room.focusedId}
                  objectIds={room.enabledObjectIds}
                  onContextLoss={reportContextLoss}
                  onHoverChange={room.focusObject}
                  onPerformanceMiss={reportPocketPerformanceMiss}
                  onReady={markReady}
                  onRotationChange={room.rotate}
                  onSelect={room.selectObject}
                  onZoomChange={room.setZoom}
                  rotation={room.rotation}
                  selectedId={room.selectedId}
                  zoom={room.zoom}
                />
              ) : (
                <LazyRoomStage
                  controlsBlocked={activePanel !== null}
                  focusedId={room.focusedId}
                  objectIds={room.enabledObjectIds}
                  onContextLoss={reportContextLoss}
                  onHoverChange={room.focusObject}
                  onReady={markReady}
                  onRotationChange={room.rotate}
                  onSelect={room.selectObject}
                  onZoomChange={room.setZoom}
                  rotation={room.rotation}
                  selectedId={room.selectedId}
                  zoom={room.zoom}
                />
              )}
            </Suspense>
          </RoomRuntimeBoundary>
        ) : null}
        {room.focusedId ? (
          <p aria-hidden="true" className={styles.objectCue} data-room-object-cue>
            <span>{ROOM_OBJECTS.find(({ id }) => id === room.focusedId)?.object}</span>
            <strong>{ROOM_OBJECTS.find(({ id }) => id === room.focusedId)?.label}</strong>
          </p>
        ) : null}
      </div>

      <RoomControls panel={activePanel} onPanelChange={setPanel} onTurn={nudgeView} />
    </section>
  );
}
