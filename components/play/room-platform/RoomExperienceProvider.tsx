"use client";

import { animate } from "animejs";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useExperienceAudio } from "@/components/experience-audio/ExperienceAudioProvider";
import {
  Component,
  createContext,
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { isRoomObjectId, ROOM_OBJECT_IDS } from "./room-object-contract";
import type { RoomRuntimeCopy } from "./room-runtime-copy";
import {
  previewFixtureFromSearch,
  routeWithPreviewFixture,
} from "./preview-fixture-navigation";
import {
  INITIAL_ROOM_STATE,
  roomExperienceReducer,
} from "./room-reducer";
import { isRoomOverview, requestsRoomDirectory, roomDirectoryHref, shouldOpenRoom, watchRoomStartupDeadline } from "./room-entry-policy";
import { useRoomCapability } from "../room-3d/useRoomCapability";
import { detectRoomCapability, type RoomCapabilityResult } from "../room-3d/room-capability";
import { useRoomFocus } from "./useRoomFocus";
import { useRoomAssetRetry } from "./useRoomAssetRetry";
import { useRoomTransitions } from "./useRoomTransitions";
import { routeObject, historyRoomObject, historyRoomDepth, historyRoomPath, roomReturnDepth, markRoomHistoryEntry, clearRoomHistoryEntry } from "./room-history";
import type {
  RoomExperienceState,
  RoomFailureReason,
  RoomObjectId,
  RoomRotation,
} from "./room-types";

type RoomExperienceContextValue = RoomExperienceState & {
  announcementLabels: RoomAnnouncementLabels;
  runtimeCopy: RoomRuntimeCopy;
  cancelRoomStartup(): void;
  exitRoom(): void;
  focusObject(id: RoomObjectId | null): void;
  resetView(): void;
  retryRoomAssets(href: string, includePending: boolean): boolean;
  returnToRoom(): void;
  rotate(rotation: RoomRotation): void;
  setZoom(zoom: number): void;
  setFallback(runtimeId: number, reason: RoomFailureReason): void;
  selectObject(id: RoomObjectId): void;
  notifyRuntimeMounted(runtimeId: number, ready: boolean): void;
  capability: RoomCapabilityResult | null;
  entry: { opening: boolean; offerOpen: boolean; offerRetry: boolean; measurementFallback: boolean };
  objectRouteActive: boolean;
  enabledObjectIds: readonly RoomObjectId[];
  simulationEnabled: boolean;
  statusMessage: string;
};

type ObjectRouteOrigin = "direct" | "room";
type RoomAnnouncementLabels = Readonly<Record<RoomObjectId, { title: string; label: string; object: string }>>;

const RoomExperienceContext = createContext<RoomExperienceContextValue | null>(
  null,
);

const LazyRoomRuntime = lazy(() =>
  import("./RoomRuntime").then((module) => ({ default: module.RoomRuntime })),
);

function isCurrentRoomEntry() {
  return isRoomOverview(window.location.pathname) &&
    !requestsRoomDirectory(new URLSearchParams(window.location.search));
}

class LazyRoomBoundary extends Component<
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

export function RoomExperienceProvider({
  announcementLabels,
  runtimeCopy,
  children,
  simulationEnabled,
  travelEnabled = false,
}: {
  announcementLabels: RoomAnnouncementLabels;
  runtimeCopy: RoomRuntimeCopy;
  children: ReactNode;
  simulationEnabled: boolean;
  travelEnabled?: boolean;
}) {
  const pathname = usePathname();
  const search = useSearchParams();
  const router = useRouter();
  const { playCue } = useExperienceAudio();
  const objectRouteActive = routeObject(pathname) !== null;
  const [state, dispatch] = useReducer(roomExperienceReducer, INITIAL_ROOM_STATE);
  const [statusMessage, setStatusMessage] = useState("");
  const [runtimeReady, setRuntimeReady] = useState(false);
  const [runtimeId, setRuntimeId] = useState(0);
  const nextRuntimeId = useRef(0);
  const activeRuntimeId = useRef<number | null>(null);
  const runtimeIsReady = useRef(false);
  const runtimeWasReady = useRef(false);
  const { startupSuppressed } = state;
  const runtimeMounted = state.entered && runtimeReady;
  const suppressStartup = useRef(false);
  const overview = isRoomOverview(pathname);
  const directory = overview && requestsRoomDirectory(search);
  const wantsStartup = overview && !directory && !startupSuppressed && !state.fallbackReason;
  const capability = useRoomCapability(overview || state.entered, wantsStartup || state.entered);
  const { cancelAssetRetry, retryRoomAssets } = useRoomAssetRetry(
    overview && !directory && !startupSuppressed && !runtimeMounted,
  );
  const entryChecking = capability?.reasons.includes("checking") === true;
  const entryPaused = capability?.reasons.includes("document-hidden") === true;
  const entryPending = wantsStartup && !runtimeMounted && (entryChecking || entryPaused || capability?.eligible === true);
  const canTryRoom = capability?.eligible || capability?.reasons.some(reason => reason === "not-probed" || reason === "probe-failed");
  const entry = useMemo(() => ({
    opening: entryPending && !entryPaused,
    offerOpen: directory && !state.fallbackReason && Boolean(canTryRoom),
    offerRetry: Boolean(state.fallbackReason && state.fallbackReason !== "pocket-performance-budget" && canTryRoom),
    measurementFallback: overview && !directory && !startupSuppressed && !runtimeMounted &&
      !entryPaused && (Boolean(state.fallbackReason) || Boolean(capability && !capability.eligible && !entryChecking)),
  }), [capability, canTryRoom, directory, entryChecking, entryPaused, entryPending, overview, runtimeMounted, startupSuppressed, state.fallbackReason]);
  const { transitionEpoch, finishTransitionVisuals, cancelTransition, trackAnimation, guaranteeTransitionCompletion } = useRoomTransitions();
  const lastInvoker = useRef<RoomObjectId | null>(null);
  const pendingFocus = useRef<RoomObjectId | null>(null);
  const pendingRoomNavigation = useRef<RoomObjectId | null>(null);
  const activeObjectRouteOrigin = useRef<ObjectRouteOrigin | null>(null);
  const activeObjectRouteDepth = useRef(0);
  const activeObjectRoutePath = useRef(pathname);
  const previousRouteObject = useRef<RoomObjectId | null>(routeObject(pathname));
  const announcementEpoch = useRef(0);
  const roomEntered = useRef(state.entered);
  const enabledObjectIds = useMemo<readonly RoomObjectId[]>(
    () =>
      travelEnabled ? ROOM_OBJECT_IDS : ROOM_OBJECT_IDS.filter((id) => id !== "travel"),
    [travelEnabled],
  );

  const announce = useCallback((message: string) => {
    const epoch = ++announcementEpoch.current;
    requestAnimationFrame(() => {
      if (epoch === announcementEpoch.current) setStatusMessage(message);
    });
  }, []);

  const focusAfterPaint = useRoomFocus();

  useEffect(() => {
    roomEntered.current = state.entered;
  }, [state.entered]);

  useEffect(() => {
    finishTransitionVisuals();
    const activeRouteObject = routeObject(pathname);
    const intendedRouteObject = pendingRoomNavigation.current;

    // A completed router transition cannot be cancelled. If an older object
    // route commits after a newer room selection, replace that stale entry
    // with the latest intent before it can clear the pending room navigation.
    if (
      activeRouteObject &&
      intendedRouteObject &&
      activeRouteObject !== intendedRouteObject
    ) {
      router.replace(
        routeWithPreviewFixture(
          `/play/${intendedRouteObject}`,
          previewFixtureFromSearch(window.location.search),
        ),
        { scroll: false },
      );
      return;
    }
    const priorRouteObject = previousRouteObject.current;
    previousRouteObject.current = activeRouteObject;
    activeObjectRoutePath.current = pathname;
    dispatch({ type: "route", id: activeRouteObject });

    if (activeRouteObject) {
      const pendingRoomEntry =
        pendingRoomNavigation.current === activeRouteObject;
      const continuingRoomObject =
        priorRouteObject === activeRouteObject &&
        activeObjectRouteOrigin.current === "room";
      const enteredFromRoom =
        pendingRoomEntry ||
        continuingRoomObject ||
        (roomEntered.current && historyRoomObject() === activeRouteObject);
      if (enteredFromRoom) {
        const storedDepth = historyRoomDepth();
        const storedPathMatches = historyRoomPath() === pathname;
        const depth = pendingRoomEntry
          ? 1
          : storedPathMatches && storedDepth
            ? storedDepth
            : Math.max(1, activeObjectRouteDepth.current + 1);
        activeObjectRouteDepth.current = depth;
        if (pendingRoomEntry || !storedPathMatches) {
          markRoomHistoryEntry(activeRouteObject, depth);
        }
      } else {
        activeObjectRouteDepth.current = 0;
        clearRoomHistoryEntry();
      }
      activeObjectRouteOrigin.current = enteredFromRoom ? "room" : "direct";
      pendingRoomNavigation.current = null;
      const object = announcementLabels[activeRouteObject];
      announce(`Opened ${object.label}: ${object.title}.`);
      if (enteredFromRoom) focusAfterPaint("[data-room-screen-entry-focus]");
      return;
    }

    activeObjectRouteOrigin.current = null;
    activeObjectRouteDepth.current = 0;
    if (isRoomOverview(pathname)) {
      const target = pendingFocus.current ?? lastInvoker.current;
      if (!target) return;
      pendingFocus.current = null;
      const object = announcementLabels[target];
      announce(`Returned to the room. ${object.label} is selected.`);
      focusAfterPaint(
        roomEntered.current
          ? [
              "[data-room-runtime-entry-focus]",
              `[data-room-overview] [data-room-object-link="${target}"]`,
            ]
          : `[data-room-overview] [data-room-object-link="${target}"]`,
      );
      return;
    }

    if (priorRouteObject) pendingFocus.current = null;
  }, [announce, announcementLabels, finishTransitionVisuals, focusAfterPaint, pathname, router]);

  useEffect(() => {
    const roomIsForeground =
      state.entered && runtimeMounted &&
      !state.fallbackReason &&
      isRoomOverview(pathname) && !directory;
    if (!roomIsForeground) return;

    const obscured = document.querySelectorAll<HTMLElement>(
      "[data-room-overview], body > .site-frame > footer",
    );
    const previousAttributes = [...obscured].map((element) => ({
      element,
      inert: element.hasAttribute("inert"),
      ariaHidden: element.getAttribute("aria-hidden"),
    }));
    const previousOverflow = document.documentElement.style.overflow;
    const skipLink = document.querySelector<HTMLAnchorElement>(".skip-link");
    const previousSkipHref = skipLink?.getAttribute("href");
    skipLink?.setAttribute("href", "#room-main");
    for (const element of obscured) {
      element.setAttribute("inert", "");
      element.setAttribute("aria-hidden", "true");
    }
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = previousOverflow;
      if (previousSkipHref) skipLink?.setAttribute("href", previousSkipHref);
      for (const { element, inert, ariaHidden } of previousAttributes) {
        if (inert) element.setAttribute("inert", "");
        else element.removeAttribute("inert");
        if (ariaHidden === null) element.removeAttribute("aria-hidden");
        else element.setAttribute("aria-hidden", ariaHidden);
      }
    };
  }, [directory, pathname, runtimeMounted, state.entered, state.fallbackReason]);

  useEffect(() => cancelTransition, [cancelTransition]);

  const selectObject = useCallback(
    (id: RoomObjectId) => {
      cancelTransition();
      if (activeRuntimeId.current === null) return;
      const epoch = transitionEpoch.current;
      lastInvoker.current = id;
      pendingRoomNavigation.current = id;
      const object = announcementLabels[id];
      playCue("interface-confirm");
      announce(`Opening the ${object.object.toLowerCase()}: ${object.label}.`);
      dispatch({ type: "select", id });
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;

      let navigated = false;
      const navigate = () => {
        if (epoch !== transitionEpoch.current || navigated) return;
        navigated = true;
        dispatch({ type: "phase", phase: "navigating", epoch });
        router.push(
          routeWithPreviewFixture(
            `/play/${id}`,
            previewFixtureFromSearch(window.location.search),
          ),
          { scroll: false },
        );
      };
      if (reduced) {
        navigate();
        return;
      }

      const transitionSurface = document.querySelector<HTMLElement>(
        "[data-room-stage-shell]",
      );
      const control = document.querySelector<HTMLElement>(
        `[data-room-object-control="${id}"]`,
      );
      if (!transitionSurface) {
        navigate();
        return;
      }

      const matchCut = () => {
        if (epoch !== transitionEpoch.current) return;
        dispatch({ type: "phase", phase: "navigating", epoch });
        trackAnimation(
          animate(transitionSurface, {
            opacity: [0.94, 0],
            duration: 180,
            ease: "in(3)",
            onComplete: navigate,
          }),
        );
      };
      const approach = () => {
        if (epoch !== transitionEpoch.current) return;
        dispatch({ type: "phase", phase: "approaching", epoch });
        trackAnimation(
          animate(transitionSurface, {
            opacity: [1, 0.94],
            duration: 260,
            ease: "inOut(3)",
            onComplete: matchCut,
          }),
        );
      };

      trackAnimation(
        animate(control ?? transitionSurface, {
          scale: control ? [1, 1.035, 1] : [1, 1.004, 1],
          duration: 140,
          ease: "out(3)",
          onComplete: approach,
        }),
      );
      guaranteeTransitionCompletion(620, epoch, navigate);
    },
    [
      announce,
      announcementLabels,
      cancelTransition,
      guaranteeTransitionCompletion,
      playCue,
      router,
      trackAnimation,
      transitionEpoch,
    ],
  );

  const returnToRoom = useCallback(() => {
    cancelTransition();
    const epoch = transitionEpoch.current;
    const activeRouteObject = routeObject(pathname);
    const target = activeRouteObject ?? lastInvoker.current ?? state.focusedId;
    if (target) { pendingFocus.current = target; lastInvoker.current = target; }
    announce(
      target
        ? `Returning to the room. ${announcementLabels[target].label} remains selected.`
        : "Returning to the room.",
    );
    playCue("interface-return");
    dispatch({ type: "return" });
    let navigated = false;
    const navigate = () => {
      if (epoch !== transitionEpoch.current || navigated) return;
      navigated = true;
      // Escape can arrive between the URL commit and the route effect. Read
      // fresh history here instead of capturing the previous page's depth.
      const returnWithBrowserHistory = activeObjectRouteOrigin.current === "room";
      const roomHistoryDepth = roomReturnDepth(
        window.location.pathname,
        activeObjectRoutePath.current,
        activeObjectRouteDepth.current,
        historyRoomPath(),
        historyRoomDepth(),
      );
      if (returnWithBrowserHistory && roomHistoryDepth > 1) {
        window.history.go(-roomHistoryDepth);
      } else if (returnWithBrowserHistory) router.back();
      else {
        router.push(
          routeWithPreviewFixture(
            "/play",
            previewFixtureFromSearch(window.location.search),
          ),
          { scroll: false },
        );
      }
    };
    requestAnimationFrame(navigate);
  }, [
    announce,
    announcementLabels,
    cancelTransition,
    pathname,
    playCue,
    router,
    state.focusedId,
    transitionEpoch,
  ]);

  const invalidateRuntime = useCallback(() => {
    activeRuntimeId.current = null;
    runtimeIsReady.current = false;
    runtimeWasReady.current = false;
    cancelTransition();
  }, [cancelTransition]);

  const cancelRoomStartup = useCallback(() => {
    // A real directory Link navigation wins even before the destination's
    // RSC response arrives. Ignore every queued callback from this runtime.
    suppressStartup.current = true;
    cancelAssetRetry();
    invalidateRuntime();
    dispatch({ type: "exit", suppressStartup: true });
  }, [cancelAssetRetry, invalidateRuntime]);

  useEffect(() => {
    if (overview && !directory) return;
    suppressStartup.current = false;
    dispatch({ type: "reset-entry" });
    // Keep an already-open scene behind its object routes for Back/focus,
    // but don't finish an abandoned startup on an object page.
    if (activeRuntimeId.current !== null && (directory || !runtimeWasReady.current)) {
      invalidateRuntime();
      dispatch({ type: "exit" });
    }
  }, [directory, invalidateRuntime, overview]);

  const failRoom = useCallback((reason: RoomFailureReason) => {
    const focusedControl = document.activeElement?.closest("[data-room-runtime]") ? document.activeElement : null;
    const wasInteractive = runtimeWasReady.current;
    invalidateRuntime();
    dispatch({ type: "fallback", reason });
    if (wasInteractive || reason === "pocket-performance-budget") {
      announce(`The interactive room is unavailable. The ${enabledObjectIds.length} object links remain available.`);
    }
    if (focusedControl) {
      const id = focusedControl.getAttribute("data-room-object-control");
      const target = isRoomObjectId(id) ? id : lastInvoker.current ?? "watch";
      focusAfterPaint(`[data-room-overview] [data-room-object-link="${target}"]`);
    }
  }, [announce, enabledObjectIds.length, focusAfterPaint, invalidateRuntime]);

  const setFallback = useCallback((id: number, reason: RoomFailureReason) => {
    if (!runtimeWasReady.current && !isCurrentRoomEntry()) return;
    if (reason === "webgl-context-lost" && document.visibilityState !== "visible") return;
    if (activeRuntimeId.current === id) failRoom(reason);
  }, [failRoom]);

  const notifyRuntimeMounted = useCallback((id: number, ready: boolean) => {
    if (activeRuntimeId.current !== id || runtimeIsReady.current === ready) return;
    if (ready && (document.visibilityState !== "visible" || (!runtimeWasReady.current && !isCurrentRoomEntry()))) return;
    runtimeIsReady.current = ready;
    setRuntimeReady(ready);
    if (!ready) return;
    runtimeWasReady.current = true;
    if (!isCurrentRoomEntry()) return;
    const focusedLink = document.activeElement?.closest("[data-room-overview] [data-room-object-link]");
    const focusedId = focusedLink?.getAttribute("data-room-object-link");
    if (isRoomObjectId(focusedId)) dispatch({ type: "focus", id: focusedId });
    announce("Interactive room opened.");
    focusAfterPaint("[data-room-runtime-entry-focus]");
  }, [announce, focusAfterPaint]);

  useEffect(() => {
    if (!wantsStartup || (!capability?.eligible && !capability?.reasons.includes("probe-failed"))) return;
    const frame = requestAnimationFrame(() => {
      // Recheck intent just before asking the browser to load a renderer.
      if (suppressStartup.current || !isCurrentRoomEntry() || !detectRoomCapability(true).eligible) return;
      if (capability.reasons.includes("probe-failed")) {
        failRoom("room-probe-failed");
        return;
      }
      if (!shouldOpenRoom({
        directory, eligible: capability.eligible, entered: state.entered,
        failed: Boolean(state.fallbackReason), attempted: activeRuntimeId.current !== null,
      })) return;
      const id = ++nextRuntimeId.current;
      activeRuntimeId.current = id;
      setRuntimeId(id);
      setRuntimeReady(false);
      playCue("room-enter");
      dispatch({ type: "enter" });
    });
    return () => cancelAnimationFrame(frame);
  }, [capability, directory, failRoom, playCue, state.entered, state.fallbackReason, wantsStartup]);

  useEffect(() => {
    if (!entryPending) return;
    return watchRoomStartupDeadline(() => {
      if (!runtimeIsReady.current && !suppressStartup.current && isCurrentRoomEntry()) {
        failRoom("room-startup-timeout");
      }
    });
  }, [entryPending, failRoom]);

  const focusObject = useCallback((id: RoomObjectId | null) => {
    dispatch({ type: "focus", id });
  }, []);

  const resetView = useCallback(() => {
    dispatch({ type: "reset-view" });
  }, []);

  const rotate = useCallback((rotation: RoomRotation) => {
    dispatch({ type: "rotate", rotation });
  }, []);

  const setZoom = useCallback((zoom: number) => {
    dispatch({ type: "zoom", zoom });
  }, []);

  const exitRoom = useCallback(() => {
    cancelRoomStartup();
    announce("Interactive room closed.");
    router.replace(roomDirectoryHref(window.location.search), { scroll: false });
    focusAfterPaint('[data-room-overview] [data-room-object-link="watch"]');
  }, [announce, cancelRoomStartup, focusAfterPaint, router]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // A nested dialog owns its Escape before the room's window listener.
      // Closing both would unmount its return-focus target.
      if (event.defaultPrevented || event.key !== "Escape") return;
      if (routeObject(pathname)) {
        event.preventDefault();
        returnToRoom();
      } else if (state.entered) {
        event.preventDefault();
        exitRoom();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    exitRoom,
    pathname,
    returnToRoom,
    state.entered,
  ]);

  const value = useMemo<RoomExperienceContextValue>(
    () => ({
      ...state,
      announcementLabels,
      runtimeCopy,
      cancelRoomStartup,
      capability,
      entry,
      exitRoom,
      focusObject,
      notifyRuntimeMounted,
      objectRouteActive,
      enabledObjectIds,
      resetView,
      returnToRoom,
      retryRoomAssets,
      rotate,
      setZoom,
      setFallback,
      selectObject,
      simulationEnabled,
      statusMessage,
    }),
    [
      announcementLabels,
      runtimeCopy,
      cancelRoomStartup,
      capability,
      entry,
      exitRoom,
      focusObject,
      notifyRuntimeMounted,
      objectRouteActive,
      enabledObjectIds,
      resetView,
      returnToRoom,
      retryRoomAssets,
      rotate,
      setZoom,
      selectObject,
      simulationEnabled,
      setFallback,
      state,
      statusMessage,
    ],
  );

  return (
    <RoomExperienceContext.Provider value={value}>
      <p
        aria-atomic="true"
        aria-live={
          state.entered && isRoomOverview(pathname)
            ? "off"
            : "polite"
        }
        className="site-visually-hidden"
        data-room-announcer
        role="status"
      >
        {statusMessage}
      </p>
      {state.entered && !directory ? (
        <LazyRoomBoundary
          key={runtimeId}
          onFailure={() => setFallback(runtimeId, "room-runtime-chunk-failed")}
        >
          <Suspense fallback={null}>
            <LazyRoomRuntime runtimeId={runtimeId} />
          </Suspense>
        </LazyRoomBoundary>
      ) : null}
      {children}
    </RoomExperienceContext.Provider>
  );
}

export function useRoomExperience(): RoomExperienceContextValue {
  const value = useContext(RoomExperienceContext);
  if (!value) {
    throw new Error("Room controls must be rendered inside RoomExperienceProvider.");
  }
  return value;
}
