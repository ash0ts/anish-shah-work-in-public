import {
  Component, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
  type CSSProperties, type ReactNode,
} from "react";
import type { SkySignal } from "../rooftops/sky-signal";
import { studyCopy } from "@/lib/play-project-copy";
import { SITE_COPY } from "@/lib/copy";
import { studyHref, type StudyId } from "@/lib/play-side-projects";
import type { AfterDarkState, RooftopSelection } from "../room-3d/AfterDarkContext";
import { rooftopLayout, TOWER } from "../room-3d/rooftop-layout";
import { frequencies } from "./SideProjects";
import styles from "./RoomRuntime.module.css";

const copy = SITE_COPY.play;
const Study = lazy(() => import("../rooftops/RooftopStudy").then(m => ({ default: m.RooftopStudy })));

export function useRoomProjects(blocked: boolean, panelOpen: boolean) {
  const [frequency, setFrequency] = useState(0);
  const { signs, id } = frequencies[frequency];
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());
  const visited = useMemo(() => signs.map(sign => seen.has(sign.study)), [signs, seen]);
  const [cue, setCue] = useState<AfterDarkState["cue"]>(null);
  const [tuning, setTuning] = useState(false);
  const [selection, setSelection] = useState<RooftopSelection>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const hover = useCallback((slot: number | null) => {
    setHovered(slot === TOWER || (slot !== null && signs[slot]) ? slot : null);
  }, [signs]);
  const [levels] = useState(() => new Float32Array(3));
  const hand = useRef({ x: 0, y: 0, active: false });
  const setHandActive = useCallback((active: boolean) => { hand.current.active = active; }, []);
  const roomTab = useRef<HTMLButtonElement>(null);
  const returnTo = useRef("");
  const restoring = useRef(false);
  const wasRevealed = useRef(false);
  const opened = typeof selection === "number";
  const reset = useCallback(() => {
    setSelection(null);
    setCue(null);
    hover(null);
    roomTab.current?.focus({ preventScroll: true });
  }, [hover]);
  const close = useCallback(() => {
    restoring.current = true;
    // The phone-sized dialog covers the buildings. Replay on the way back.
    setCue(last => last && { ...last });
    setSelection(wasRevealed.current ? "all" : null);
    hover(null);
  }, [hover]);
  // Native dialog.close() first moves focus to the element that preceded
  // showModal(). Only after that cleanup is the actual light focusable.
  useLayoutEffect(() => {
    if (!restoring.current || opened) return;
    restoring.current = false;
    document.querySelector<HTMLElement>(returnTo.current)?.focus({ preventScroll: true });
  }, [opened]);
  const tuned = useCallback(() => setTuning(false), []);
  const tune = useCallback((next: number) => {
    if (tuning || opened || blocked || panelOpen) return;
    setSelection("all");
    hover(null);
    if (next === frequency) return;
    setCue(null);
    setTuning(true);
    setFrequency(next);
  }, [blocked, frequency, hover, opened, panelOpen, tuning]);
  const select = useCallback((index: number, signId?: string) => {
    if (tuning || opened || blocked || panelOpen) return;
    if (index === TOWER) {
      tune((frequency + 1) % frequencies.length);
      return;
    }
    if (!signs[index]) return;
    // The row of names is remounted after the dialog closes.
    returnTo.current = signId ? `[data-open-sign="${signId}"]` : `[data-roof-slot="${index}"]`;
    wasRevealed.current = selection === "all";
    setCue(null);
    setSeen(previous => new Set(previous).add(signs[index].study));
    setSelection(index);
  }, [blocked, frequency, opened, panelOpen, selection, signs, tune, tuning]);

  if (blocked && selection !== null) setSelection(null);
  const mastHovered = hovered === TOWER;
  const target = blocked ? null : selection ?? (mastHovered ? null : hovered);
  const lighting = useMemo<AfterDarkState>(() => ({
    hand, setHandActive, levels, target, hover, select, frequency, visited, cue, tuned, mastHovered,
  }), [hover, levels, select, setHandActive, target, frequency, visited, cue, tuned, mastHovered]);

  useEffect(() => {
    if (selection !== "all" || panelOpen || blocked) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      reset();
    };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [selection, panelOpen, blocked, reset]);

  return { lighting, id, tune, setCue, roomTab, selection, setSelection, select, reset, close, hovered, opened, signs, tuning };
}

type Controls = ReturnType<typeof useRoomProjects>;

export function ProjectTabs({ controls }: { controls: Controls }) {
  const { selection, roomTab, setSelection } = controls;
  return (
    <>
      {selection !== null && (
        // eslint-disable-next-line @next/next/no-html-link-for-pages
        <a className={styles.collection} href="/play/projects">{copy["projects-index"]} <span aria-hidden="true">↗</span></a>
      )}
      <div className={styles.tabs} role="group" aria-label={copy["intro-title"]}>
        <button type="button" ref={roomTab} aria-pressed={selection === null} onClick={controls.reset}>
          {copy["room-tab"]}
        </button>
        <button type="button" data-room-projects aria-controls="room-project-details"
          aria-pressed={selection !== null} onClick={() => setSelection("all")}>
          {copy["side-projects-title"]}
        </button>
      </div>
    </>
  );
}

// Only keyboard focus uses this overlay. A pointer on the sky still has to
// pass the room's ray, drag, pinch and cancellation checks.
export function RooftopKeys({ controls }: { controls: Controls }) {
  const ref = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<ReturnType<typeof rooftopLayout>>();
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => {
      if (width && height) setLayout(rooftopLayout(width / height < 1.12, width, height));
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  const mast = layout?.mast;
  return (
    <div className={styles.rooftopKeys} ref={ref}>
      <span id="rooftop-visited" hidden>{copy["side-projects-visited"]}</span>
      {layout?.points.slice(0, controls.signs.length).map(([x, y, w], index) => (
        <button type="button" key={index} data-roof-slot={index} aria-label={controls.signs[index].name}
          data-visited={controls.lighting.visited[index] || undefined}
          aria-describedby={controls.lighting.visited[index] ? "rooftop-visited" : undefined}
          aria-haspopup="dialog" aria-disabled={controls.tuning}
          style={{ left: x / layout.W * 100 + "%", top: y / layout.H * 100 + "%",
            width: w * 1.08 / layout.W * 100 + "%", height: w * .78 / layout.H * 100 + "%" }}
          onFocus={() => controls.lighting.hover(index)} onBlur={() => controls.lighting.hover(null)}
          onClick={() => controls.lighting.select(index)} />
      ))}
      {layout && mast && <button type="button" data-roof-slot={TOWER} aria-label={copy["side-projects-tower"]}
        aria-disabled={controls.tuning}
        style={{ left: mast.x / layout.W * 100 + "%", top: mast.bottom / layout.H * 50 + "%",
          width: mast.radius / layout.W * 200 + "%", height: mast.bottom / layout.H * 100 + "%" }}
        onFocus={() => controls.lighting.hover(TOWER)} onBlur={() => controls.lighting.hover(null)}
        onClick={() => controls.lighting.select(TOWER)} />}
    </div>
  );
}

class StudyBoundary extends Component<{ children: ReactNode; id: StudyId }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed
      ? <a href={studyHref(this.props.id)}>{copy["side-projects-fallback"]}</a> : this.props.children;
  }
}

const FLIGHT_MS = 420;
const RETURN_SPEED = 2.3;

function OpenSign({ slot, controls }: { slot: number; controls: Controls }) {
  const { signs, close: finish, setCue, lighting: { cue } } = controls;
  const project = signs[slot];
  const respond = (signal: SkySignal) => setCue({ ...signal, slot });
  const dialog = useRef<HTMLDialogElement>(null);
  const flight = useRef<Animation | null>(null);
  const returnTimer = useRef<number | null>(null);
  const [current, change] = useState<StudyId>(project.study);
  const close = () => {
    if (returnTimer.current !== null) return;
    const motion = flight.current;
    if (!motion || matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)").matches) {
      finish();
      return;
    }
    // An interrupted opening can reverse early. A stalled animation timeline
    // must not hold focus in the dialog past the full return duration.
    const complete = () => {
      if (returnTimer.current === null) return;
      window.clearTimeout(returnTimer.current);
      returnTimer.current = null;
      motion.onfinish = null;
      finish();
    };
    returnTimer.current = window.setTimeout(complete, Math.ceil(FLIGHT_MS / RETURN_SPEED));
    motion.onfinish = complete;
    motion.playbackRate = -RETURN_SPEED;
    motion.play();
  };
  useLayoutEffect(() => {
    const node = dialog.current!;
    const origin = document.querySelector(`[data-roof-slot="${slot}"]`)?.getBoundingClientRect();
    node.showModal();
    if (origin && !matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)").matches) {
      // Move the same illuminated face out from its roof. Measure the stable
      // center, independent of the lazy example's eventual content height.
      const x = origin.left + origin.width / 2 - innerWidth / 2;
      const y = origin.top + origin.height / 2 - innerHeight / 2;
      // Keep the illustration's proportions through the shutter opening.
      flight.current = node.animate([
        { opacity: .3, transform: `translate(${x}px,${y}px) scale(.16)`, clipPath: "inset(36% 22% round 1rem)" },
        { opacity: 1, transform: "translate(0,0) scale(1)", clipPath: "inset(0 round .4rem)" },
      ], { duration: FLIGHT_MS, easing: "cubic-bezier(.21,.83,.22,1)" });
    }
    return () => {
      if (returnTimer.current !== null) window.clearTimeout(returnTimer.current);
      returnTimer.current = null;
      if (flight.current) {
        flight.current.onfinish = null;
        flight.current.cancel();
      }
      flight.current = null;
      node.close();
    };
  }, [slot]);

  return (
    <dialog ref={dialog} className={styles.sign} aria-label={studyCopy(current).tool} data-current={current} data-open-rooftop={project.id}
      style={{ "--light": project.light } as CSSProperties}
      onCancel={event => { event.preventDefault(); close(); }}
      onKeyDown={event => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        close();
      }}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className={styles.face}>
        <div className={styles.rail}>
          {cue ? <svg className={styles.signal} aria-hidden="true" viewBox="0 0 72 36">
            {cue.lights.map((light, i) => (
              <rect key={i} width="4" height="4" rx="1" x={i % 12 * 6} y={Math.floor(i / 12) * 6}
                opacity={.14 + .86 * Math.abs(light)} fill={light < 0 ? "#ff8372" : "currentColor"} />
            ))}
          </svg> : <span aria-hidden="true">✦</span>}
          <button type="button" aria-label={copy["room-close-panel"]} onClick={close}>×</button>
        </div>
        <StudyBoundary id={current}>
          <Suspense fallback={<p role="status">{copy["side-projects-loading"]}</p>}>
            <Study project={project} current={current} onSignal={respond} change={id => {
              setCue(null);
              change(id);
              dialog.current?.scrollTo(0, 0);
              dialog.current?.querySelector("button")?.focus({ preventScroll: true });
            }} />
          </Suspense>
        </StudyBoundary>
      </div>
    </dialog>
  );
}

export function ProjectDetails({ controls }: { controls: Controls }) {
  const { selection, tuning, signs, select, lighting: { target, mastHovered, visited } } = controls;
  const project = typeof target === "number" ? signs[target] : null;
  return (
    <div id="room-project-details" data-room-project={project?.id} className={styles.projectDetails}>
      {target === "all" ? (
        <div className={styles.projectLinks} aria-live="polite">
          {signs.map(({ key, name, light }, index) =>
            <button key={key} type="button" data-open-sign={key} data-visited={visited[index] || undefined}
              aria-describedby={visited[index] ? "rooftop-visited" : undefined} aria-haspopup="dialog" aria-disabled={tuning}
              onClick={() => select(index, key)}><span style={{ color: light }} aria-hidden="true">✦</span>{name}</button>)}
        </div>
      ) : project ? (
        <p><strong style={{ color: project.light }}>{project.name}</strong> {project.summary}</p>
      ) : <p className={styles.mistHint}>{copy[mastHovered ? "side-projects-broadcast" : "side-projects-hint"]}</p>}
      {target === "all" && <button type="button" data-tune-tower className={styles.tuner} aria-disabled={tuning}
        onClick={() => select(TOWER)}>
        <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.6" aria-hidden="true">
          <circle cx="12" cy="10" r="1.3" fill="currentColor" />
          <path d="m8 22 4-11 4 11M10 18h4" />
          <path d="M8 6q-4 4 0 8m8-8q4 4 0 8M5 3q-7 7 0 14M19 3q7 7 0 14" />
        </svg>
        {copy["side-projects-tune"]}
        <span>{controls.lighting.frequency + 1}/{frequencies.length}</span>
      </button>}
      {typeof selection === "number" && <OpenSign slot={selection} controls={controls} />}
    </div>
  );
}
