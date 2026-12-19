import { Fragment } from "react";
import { SITE_COPY } from "@/lib/copy";
import { cueSeconds, frameGap, production } from "./Reabd.cues";
import styles from "./Reabd.module.css";

const copy = SITE_COPY.play;

// An original pair of silent illustrations. Framing changes around the
// same horizon point, while the registration marks stay on the viewfinder.
export function CuePrint({ cover = false }: { cover?: boolean }) {
  return (
    <svg className={cover ? styles.cover : styles.print} viewBox="0 0 640 294" aria-hidden="true">
      <defs>
        <radialGradient id="reabd-sky" cy=".54" r=".64">
          <stop stopColor="#ffe3ae"/>
          <stop offset=".18" stopColor="var(--halo)"/>
          <stop offset=".54" stopColor="var(--haze)"/>
          <stop offset="1" stopColor="#090e22"/>
        </radialGradient>
        <linearGradient id="reabd-floor" x2="0" y2="1">
          <stop stopColor="var(--haze)"/>
          <stop offset=".4" stopColor="#18112e"/>
          <stop offset="1" stopColor="#070c1e"/>
        </linearGradient>
        <g id="reabd-bank">
          {Array.from({ length: 10 }, (_, i) => (
            <path key={i} fill="#100e29" stroke="var(--edge)" strokeWidth="1.6"
              transform={`translate(${-i * 7} ${i * 8})`}
              d="M-4 115C38 136 54 28 91 54S152 165 196 134S217 146 317 159V181H-4Z"/>
          ))}
        </g>
        <g id="reabd-camera">
          <use href="#reabd-bank"/>
          <use href="#reabd-bank" transform="translate(640) scale(-1 1)"/>
          <path fill="url(#reabd-floor)" d="M0 159H640V294H0Z"/>
          <g stroke="var(--edge)" strokeWidth="1" opacity=".55">
            {Array.from({ length: 17 }, (_, i) => (
              <path key={i} d={`M320 159L${320 + (i - 8) * 106} 294`} />
            ))}
            {[163, 170, 182, 201, 232, 280].map(y => <path key={y} d={`M0 ${y}H640`}/>)}
          </g>
          <circle cx="320" cy="159" r="49" fill="#100d21" stroke="#ffcf93" strokeWidth="2"/>
          <circle cx="320" cy="159" r="59" fill="none" stroke="#ffedd9" strokeWidth="1.5" strokeDasharray="1 6"/>
        </g>
      </defs>
      <rect width="640" height="294" fill="url(#reabd-sky)"/>
      <use href="#reabd-camera" className={styles.push}
        transform={`translate(320 159) scale(${production.pushIn}) translate(-320 -159)`} />
      <use href="#reabd-camera" className={styles.burst} />
      <g className={styles.burst} fill="none" stroke="#fff2d6">
        <circle cx="320" cy="159" r="40" fill="#fff2d6"/>
        <circle cx="320" cy="159" r="87" strokeWidth="5"/>
        <circle cx="320" cy="159" r="96" strokeWidth="1.5"/>
        <circle cx="320" cy="159" r="142" strokeWidth="1.5" opacity=".76"/>
        <path fill="#ffe5b9" stroke="none" d="M22 159L312 152L320 11L328 152L618 159L328 166L320 290L312 166Z"/>
      </g>
      <path fill="none" stroke="#fff2de" strokeWidth="2" d="M18 42V18H46M594 18H622V42M18 252V276H46M594 276H622V252M311 159H329M320 150V168"/>
    </svg>
  );
}

export function Reabd() {
  return (
    <fieldset className={styles.desk}>
      <legend>{copy["projects-reabd-cue"]}</legend>
      {production.cues.map(({ id, frame }, index) => (
        <Fragment key={id}>
          <input type="radio" name="reabd-cue" id={`reabd-${id}`} value={id}
            defaultChecked={index === 0} data-sky-value={id} />
          <label htmlFor={`reabd-${id}`}>
            <strong>{copy[`projects-reabd-${id}`]}</strong>
            <span>{copy["projects-reabd-frame"]} {frame}</span>
            <span>{cueSeconds(frame)} s</span>
          </label>
        </Fragment>
      ))}
      <div className={styles.offset}>
        <span>{frameGap} {copy["projects-reabd-gap"]}</span>
        <i aria-hidden="true" style={{ backgroundSize: `${100 / frameGap}% 100%` }} />
        <span>{production.fps} {copy["projects-reabd-rate"]}</span>
      </div>
      <CuePrint />
      <div className={styles.caption} aria-live="polite" aria-atomic="true">
        <p className={styles.push}>
          <span>1.00× → {production.pushIn.toFixed(2)}×</span> {copy["projects-reabd-lead-note"]}
        </p>
        <p className={styles.burst}>
          <span>{production.pushIn.toFixed(2)}× → 1.00×</span> {copy["projects-reabd-drop-note"]}
        </p>
      </div>
    </fieldset>
  );
}
