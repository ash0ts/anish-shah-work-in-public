"use client";

import { useId, useRef, type CSSProperties } from "react";
import { SITE_COPY } from "@/lib/copy";
import styles from "./Guitar.module.css";

const copy = SITE_COPY.play;

// TabToPitch's four-bar CC0 study. Each voicing runs from string 6 to 1.
const progression = [
  { chord: "Dm7", bass: "D2", open: "××0211", high: "×5×565", top: ["F4", "A4"] },
  { chord: "G7", bass: "G1", open: "320001", high: "××5767", top: ["F4", "B4"] },
  { chord: "Cmaj7", bass: "C2", open: "×32000", high: "8××987", top: ["E4", "B4"] },
  { chord: "Am7", bass: "A1", open: "×02010", high: "5××988", top: ["E4", "C5"] },
];

// Keep both shapes on the same nine-fret neck. A missing dot means
// either an open string or a muted one, distinguished by the tab above it.
function marker(fret: string) {
  return Number(fret) > 0 ? `translateY(${Number(fret) * 16 - 8}px) scale(1)` : "translateY(0px) scale(0)";
}

function Shape({ chord, bass, open, high, top, bar }: typeof progression[number] & { bar: number }) {
  const positions = [
    { shape: open, style: styles.open, name: copy["projects-chords-open"], clip: "original" },
    { shape: high, style: styles.high, name: copy["projects-chords-higher"], clip: "moved" },
  ];
  return (
    <figure className={styles.shape}>
      <figcaption>{chord}</figcaption>
      {positions.map(({ shape, style }) => (
        <div key={shape} className={style}>
          <span className={styles.frets}>
            {[...shape].map((fret, string) => <span key={string}>{fret}{" "}</span>)}
          </span>
        </div>
      ))}
      <svg aria-hidden="true" viewBox="0 -2 108 148">
        <path d="M9 0H99" stroke="currentColor" strokeWidth="3" />
        {[3, 5, 7, 9].map(fret => (
          <circle key={fret} cx="54" cy={fret * 16 - 8} r="2.8" fill="var(--dim)" opacity=".42" />
        ))}
        {Array.from({ length: 9 }, (_, i) => (
          <path key={i} d={`M9 ${(i + 1) * 16}H99`} stroke="var(--dim)" opacity=".42" />
        ))}
        {[...open].map((fret, string) => (
          <g key={string} transform={`translate(${9 + 18 * string},0)`}>
            <path d="M0 0V144" stroke="var(--dim)" strokeWidth={1.7 - string * .18} />
            <circle className={styles.note} r="6.2"
              style={{ "--low": marker(fret), "--high": marker(high[string]) } as CSSProperties} />
          </g>
        ))}
      </svg>
      {positions.map(({ shape, style, name, clip }, index) => (
        <div key={shape} className={style}>
          <span className={styles.top}>{copy["projects-chords-top"]} {top[index]}</span>
          <span className={styles.bass}>{copy["projects-chords-bass"]} {bass}</span>
          <audio controls preload="none" data-sky-value={shape} aria-label={`${chord}, ${name}`}
            src={`/assets/play/projects/tab-to-pitch/${clip}-${bar}.wav`} />
        </div>
      ))}
    </figure>
  );
}

export function Chords() {
  const group = useId();
  const current = useRef<HTMLAudioElement | null>(null);
  function stopStrum() {
    const player = current.current;
    if (!player) return;
    player.pause();
    if (player.currentTime) player.currentTime = 0;
    current.current = null;
  }
  return (
    <fieldset className={styles.chords} onChange={stopStrum} onPlay={({ target }) => {
      if (!(target instanceof HTMLAudioElement) || current.current === target) return;
      stopStrum();
      current.current = target;
    }}>
      <legend>{copy["projects-chords-position"]}</legend>
      <input type="radio" data-sky-value={progression[0].open} id={group + "-open"} name={group} defaultChecked />
      <label htmlFor={group + "-open"}>{copy["projects-chords-open"]}</label>
      <input type="radio" data-sky-value={progression[0].high} id={group + "-high"} name={group} className={styles.moved} />
      <label htmlFor={group + "-high"}>{copy["projects-chords-higher"]}</label>
      <p>{copy["projects-chords-listen"]}</p>
      <div className={styles.necks}>
        {progression.map((bar, index) => <Shape key={bar.chord} bar={index + 1} {...bar} />)}
      </div>
      <p>{copy["projects-chords-key"]}</p>
    </fieldset>
  );
}

// Each hex digit represents 50 ms of stereo RMS, scaled to that part's
// loudest bin. Drawing the envelopes never requires fetching the recordings.
const parts = [
  ["source", "c99888f99899aa88c8aab899bae89877e99898c9a898a987d8a9d898cab88886"],
  ["rhythm", "eb9710fb1097eb1000fb1097eb971000fb9710fb10c9fb1000fb10c9fb971000"],
  ["lead", "00cba8caa8effceffceffceffccaa81000effceffceffccaa8cba8cba8caa810"],
  ["bass", "efeddeeddeedeeecffeddeeddeedeeecfeecfeecfeecdddcfeecfeecfeecdddc"],
  ["drums", "f32242f192113110f100f10092f07421f10031f092003100f100f100b3f3a583"],
] as const;

function envelope(bins: string) {
  return [...bins].map((digit, index) => {
    const height = Number.parseInt(digit, 16);
    return `M${index * 4 + 2} ${15 - height}V${17 + height}`;
  }).join("");
}

// Written rhythm part, bars 5 and 6. One slot per sixteenth note.
const rhythm = [
  ["---3-----3------", "0--3-00--3-00---", "0--1--0--1--0---", "00----0-----00--"],
  ["3---------------", "3--5-88--5-88---", "11-5--8--5--8---", "---5--8--5--88--"],
];

export function Listening() {
  const current = useRef<HTMLAudioElement | null>(null);
  return (
    <div className={styles.listening}>
      {parts.map(([part, bins]) => {
        const label = copy[`projects-listening-${part}`];
        const path = envelope(bins);
        return (
          <div className={styles.track} key={part}>
            <strong>{label}</strong>
            <svg aria-hidden="true" viewBox="0 0 256 32" preserveAspectRatio="none" strokeWidth="2.5">
              <path d={path} stroke="var(--dim)" />
              <path d={path} stroke="var(--accent)" className={styles.played} />
            </svg>
            <audio controls preload="none" data-sky-value={bins} aria-label={label}
              src={`/assets/play/projects/toraneko/${part}-excerpt-bars-5-6.wav`}
              onPlay={({ currentTarget: player }) => {
                if (current.current && current.current !== player) current.current.pause();
                current.current = player;
              }}
              onTimeUpdate={({ currentTarget: player }) => {
                const elapsed = player.currentTime / player.duration || 0;
                player.parentElement?.style.setProperty("--played", elapsed * 100 + "%");
              }}
            />
          </div>
        );
      })}
      <details>
        <summary>{copy["projects-listening-tab"]}</summary>
        <p>{copy["projects-listening-count"]}</p>
        <div className={styles.bars}>
          {rhythm.map((strings, index) => (
            <div key={index}>
              <strong>{copy["projects-listening-bar"]} {5 + index}</strong>
              <pre>{["  1    2    3    4", ...["----------------", "----------------", ...strings].map(
                (notes, string) => `${"eBGDAD"[string]}|${notes.match(/.{4}/g)?.join(" ")}|`,
              )].join("\n")}</pre>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
