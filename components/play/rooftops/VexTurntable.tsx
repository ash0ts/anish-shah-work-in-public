"use client";

import { useRef, useState, useSyncExternalStore, type PointerEvent } from "react";
import { SITE_COPY } from "@/lib/copy";
import styles from "./Vex.module.css";

const copy = SITE_COPY.play;
// Pocket Rival R1.3, PedalPartner 8b80961. Projected from the 107-part
// STEP (SHA-256 1a72e7ebf4c1380f958f34406d0cff4dc0e0ef168d0676914b399e98bf003910)
// with the project's render_hero.py setup. 15° per frame from the studio
// angle, fixed lights. The exploded view uses that same assembly.
const frames = 24;
const subscribe = () => () => {};
const frameUrl = (frame: number) => `/assets/play/projects/vex/angle-${String(frame).padStart(2, "0")}.webp`;

// Only the selected view is requested. Native view selectors and the first
// studio render remain available if scripting or pointer input is unavailable.
export function VexTurntable({ onChoice }: { onChoice?: (value: string) => void }) {
  const [frame, setFrame] = useState(0);
  const drag = useRef<{ id: number; x: number; start: number } | null>(null);
  const interactive = useSyncExternalStore(subscribe, () => true, () => false);

  function turn(next: number) {
    if (next === frame) return;
    setFrame(next);
    onChoice?.(String(next));
  }

  function rotate(event: PointerEvent<HTMLImageElement>) {
    const origin = drag.current;
    if (!origin || event.pointerId !== origin.id) return;
    const steps = Math.round((origin.x - event.clientX) * frames / event.currentTarget.clientWidth);
    turn(((origin.start + steps) % frames + frames) % frames);
  }

  return (
    <div className={styles.turntable}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img width={1120} height={1120} src={frameUrl(frame)} alt={copy["projects-pedal-look-alt"]}
        draggable={false} loading="lazy" onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { id: event.pointerId, x: event.clientX, start: frame };
        }}
        onPointerMove={rotate} onLostPointerCapture={() => { drag.current = null; }} />
      {interactive && <label className={styles.turn}>
        <span>{copy["projects-pedal-turn"]}</span>
        <input type="range" min={0} max={frames - 1} value={frame}
          aria-label={copy["projects-pedal-rotate"]} aria-valuetext={`${frame * 15}°`}
          onChange={event => turn(event.currentTarget.valueAsNumber)} />
        <span>{frame * 15}°</span>
      </label>}
    </div>
  );
}
