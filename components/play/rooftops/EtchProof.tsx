"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import styles from "./Etch.module.css";

// The original landscape stays aligned with either print at every zoom.
// Compare works without scripting too, with a fixed divider in the middle.
export function EtchProof({ children, source, dividerLabel }: {
  children: ReactNode;
  source: ReactNode;
  dividerLabel: string;
}) {
  const [position, setPosition] = useState(50);
  return (
    <div className={styles.proofs} style={{ "--divider": `${position}%` } as CSSProperties}>
      <div className={styles.original}>{source}</div>
      <div className={styles.contour} aria-live="polite">{children}</div>
      <div className={styles.slider}>
        <input type="range" min="0" max="100" value={position}
          onChange={event => setPosition(event.currentTarget.valueAsNumber)}
          aria-label={dividerLabel} aria-valuetext={`${position}%`} />
        <span aria-hidden="true">↔</span>
      </div>
    </div>
  );
}
