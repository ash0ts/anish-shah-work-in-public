"use client";

import { Fragment, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { SITE_COPY } from "@/lib/copy";
import styles from "./Guitar.module.css";

const copy = SITE_COPY.play;
const subscribe = () => () => {};

// Keep the same native, user-started players available before hydration and
// without scripts. A blocked custom play request falls back to native controls.
function Clip({ name, src, signal, wave }: { name: string; src: string; signal: string; wave?: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const [native, setNative] = useState(false);
  const [state, setState] = useState<"play" | "pause" | "replay">("play");
  const enhanced = ready && !native;
  const action = copy[`projects-listening-${state}`];
  const label = (
    <>
      {enhanced && (
        <svg className={styles.toggle} aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
          <path fill="currentColor" d={state === "pause" ? "M2 1H6V15H2ZM10 1H14V15H10Z" : "M3 1L15 8L3 15Z"} />
        </svg>
      )}
      {wave ? name : `${action} ${name}`}
    </>
  );
  return (
    <div className={wave ? styles.track : styles.strum} data-playing={state === "pause" || undefined}>
      {enhanced ? (
        <button type="button" aria-label={`${action} ${name}`} onClick={() => {
          const player = audio.current;
          if (!player) return;
          if (player.paused) {
            player.play().catch(error => { if (error.name !== "AbortError") setNative(true); });
          } else player.pause();
        }}>{label}</button>
      ) : wave ? <strong>{name}</strong> : null}
      {wave && (
        <svg className={styles.wave} aria-hidden="true" viewBox="0 0 256 32" preserveAspectRatio="none" strokeWidth="2.5">
          <path d={wave} stroke="currentColor" />
        </svg>
      )}
      <audio ref={audio} hidden={enhanced} controls preload="none" data-sky-value={signal} aria-label={name} src={src}
        onPlay={() => setState("pause")} onPause={() => setState("play")} onEnded={() => setState("replay")} />
    </div>
  );
}

function useSolo() {
  const current = useRef<HTMLAudioElement | null>(null);
  function stop() {
    const player = current.current;
    if (!player) return;
    player.pause();
    if (player.currentTime) player.currentTime = 0;
    current.current = null;
  }
  function start(player: EventTarget) {
    if (!(player instanceof HTMLAudioElement) || player === current.current) return;
    stop();
    current.current = player;
  }
  return { start, stop };
}

// “One progression, many places” from TabToPitch's src/player/demo.ts.
// Shapes read low E to high e. Each clip plays only the guitar, without
// the separate bass staff. The melody comes from the first string.
const progression = [
  { chord: "Dm7", open: "××0211", high: "×5×565" },
  { chord: "G7", open: "320001", high: "××5767" },
  { chord: "Cmaj7", open: "×32000", high: "8××987" },
  { chord: "Am7", open: "×02010", high: "5××988" },
] as const;
const melody: Record<string, string> = { 0: "E4", 1: "F4", 5: "A4", 7: "B4", 8: "C5" };
const strings = ["e", "B", "G", "D", "A", "E"];
const positions = ["open", "high"] as const;

function Neck() {
  return (
    <div className={styles.neck} aria-hidden="true">
      {strings.map((note, i) => <span key={note} className={styles.string} style={{gridRow: i + 1}}>{note}</span>)}
      {Array.from({ length: 9 }, (_, i) =>
        <span key={i} className={styles.fret} style={{gridColumn: i + 3}}>{i + 1}</span>)}
    </div>
  );
}

function Fingering({ shape, bar, higher }: { shape: string; bar: number; higher: boolean }) {
  return (
    <div className={higher ? styles.high : styles.open}>
      <div className={styles.fingers}>
        {[...shape].map((fret, i) => (
          <span key={i} data-skipped={fret === "×" || undefined}
            style={{gridArea: `${6 - i} / ${2 + (Number(fret) || 0)}`}}>{fret}</span>
        ))}
      </div>
      <div className={styles.sound}>
        <Clip name={progression[bar].chord} signal={shape}
          src={`/assets/play/projects/tab-to-pitch/${higher ? "moved" : "original"}-${bar + 1}.wav`} />
        <span>{copy["projects-chords-top"]} <b>{melody[shape[5]]}</b></span>
        <span>{copy["projects-chords-listen"]}</span>
      </div>
    </div>
  );
}

export function Chords({ standalone = false }: { standalone?: boolean } = {}) {
  const Heading = standalone ? "h1" : "h2";
  const group = useId();
  const solo = useSolo();
  const [bar, setBar] = useState(0);
  const [position, setPosition] = useState<typeof positions[number]>("open");
  return (
    <div className={styles.lesson} onPlay={event => solo.start(event.target)}>
      <header className={styles.mast}>
        <Heading id="rooftop-title">
          <svg className={styles.pick} aria-hidden="true" viewBox="0 0 54 60">
            <path fill="currentColor" d="M27,59Q3,45 1,17C0,-4 54,-4 53,17Q51,45 27,59Z" />
            <path stroke="var(--page)" fill="none" strokeWidth="3" d="M10 19L31 11M13 26L43 15M16 33L41 24M19 40L31 36" />
          </svg>
          {copy["side-project-tab-to-pitch-name"]}
        </Heading>
        <p>{copy["projects-chords-intro"]}</p>
      </header>
      <fieldset className={styles.lessonBody} onChange={solo.stop}>
        <legend>{copy["projects-chords-position"]}</legend>
        <strong>{copy["projects-chords"]}</strong>
        {positions.map((key, i) => (
          <Fragment key={key}>
            <input type="radio" name={group} id={group + "-" + key} data-sky-value={progression[bar][key]}
              defaultChecked={!i} onChange={() => setPosition(key)} />
            <label htmlFor={group + "-" + key}>{copy[i ? "projects-chords-higher" : "projects-chords-open"]}</label>
          </Fragment>
        ))}
        <fieldset className={styles.changes}>
          <legend>{copy["projects-chords-choose"]}</legend>
          <Neck />
          {progression.map(({ chord, high, open }, index) => (
            <Fragment key={chord}>
              <input type="radio" name={group + "-chord"} id={group + chord} defaultChecked={!index}
                data-sky-value={progression[index][position]} onChange={() => setBar(index)} />
              <label htmlFor={group + chord}>
                {chord}
                <span className={styles.open}>{melody[open[5]]}</span>
                <span className={styles.high}>{melody[high[5]]}</span>
              </label>
              <div className={styles.voicing}>
                <Fingering shape={open} bar={index} higher={false} />
                <Fingering shape={high} bar={index} higher />
              </div>
            </Fragment>
          ))}
        </fieldset>
      </fieldset>
      <footer className={styles.credits}>
        <p>{copy["projects-chords-key"]}</p>
        <p>{copy["projects-chords-result"]}</p>
      </footer>
    </div>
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

// Toraneko's authored “Evidence in Drop D”, bars 5–6. One column per
// sixteenth note. Both upper strings are silent in these two measures.
const rhythm = [
  ["---3-----3------", "0--3-00--3-00---", "0--1--0--1--0---", "00----0-----00--"],
  ["3---------------", "3--5-88--5-88---", "11-5--8--5--8---", "---5--8--5--88--"],
];
const tuning = ["e", "B", "G", "D", "A", "D"];

function Tab({ notes, bar }: { notes: string[]; bar: number }) {
  const rows = ["----------------", "----------------", ...notes];
  return (
    <div className={styles.tab}>
      <div className={styles.beats}>
        <b>{copy["projects-listening-bar"]} {bar}</b>
        {[1, 2, 3, 4].map(beat => <span aria-hidden="true" key={beat}>{beat}</span>)}
      </div>
      <pre className={styles.plainTab}>{["  1    2    3    4", ...rows.map(
        (row, i) => `${tuning[i]}|${row.match(/.{4}/g)?.join(" ")}|`,
      )].join("\n")}</pre>
      {tuning.map((pitch, i) => (
        <div key={i} className={styles.line} aria-hidden="true">
          <b>{pitch}</b>
          {[...rows[i]].map((fret, index) => fret === "-" ? null :
            <span key={index} style={{gridColumn: index + 2}}>{fret}</span>)}
        </div>
      ))}
      <i aria-hidden="true" />
    </div>
  );
}

export function Listening({ standalone = false }: { standalone?: boolean } = {}) {
  const Heading = standalone ? "h1" : "h2";
  const solo = useSolo();
  const studio = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<HTMLAudioElement | null>(null);

  // Follow the audio clock even on seek, using 16 slots in each measure.
  // Motion reduction keeps the tab and all five auditions, without a sweep.
  useEffect(() => {
    const rack = studio.current;
    if (!active || !rack) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame: number;
    function follow() {
      if (!active || !rack || motion.matches) return;
      const elapsed = active.currentTime / active.duration || 0;
      rack.style.setProperty("--elapsed", String(elapsed));
      frame = requestAnimationFrame(follow);
    }
    follow();
    return () => {
      cancelAnimationFrame(frame);
      rack.style.removeProperty("--elapsed");
    };
  }, [active]);

  return (
    <div ref={studio} className={styles.studio}
      onPlay={event => {
        if (event.target instanceof HTMLAudioElement) {
          solo.start(event.target);
          setActive(event.target);
        }
      }}
      onPause={event => setActive(player => player === event.target ? null : player)}>
      <header className={styles.mast}>
        <Heading id="rooftop-title">
          <svg aria-hidden="true" className={styles.cat} viewBox="0 0 64 56">
            <path d="M3,1L21,11Q32,8 43,11L61,1L64,32Q63,53 32,55Q1,53 0,32Z" fill="currentColor" />
            <path d="M6 29H17L22 21L28 40L36 16L42 35L47 29H58" fill="none" stroke="var(--page)" strokeWidth="4" />
          </svg>
          {copy["projects-toraneko"]}
        </Heading>
        <p>{copy["projects-listening-intro"]}</p>
      </header>
      <div className={styles.song}>
        <strong>{copy["projects-listening"]}</strong>
        <span>{copy["projects-listening-rate"]}</span>
      </div>
      <div className={styles.tracks}>
        {parts.map(([part, bins]) => (
          <Clip key={part} name={copy[`projects-listening-${part}`]} wave={envelope(bins)} signal={bins}
            src={`/assets/play/projects/toraneko/${part}-excerpt-bars-5-6.wav`} />
        ))}
      </div>
      <div className={styles.score}>
        <div className={styles.cue}>
          <strong>{copy["projects-listening-tab"]}</strong>
          <p>{copy["projects-listening-cue"]}</p>
        </div>
        <div className={styles.bars}>
          {rhythm.map((notes, index) => <Tab key={index} notes={notes} bar={5 + index} />)}
        </div>
      </div>
      <footer className={styles.credits}>
        <details>
          <summary>{copy["projects-listening-guide"]}</summary>
          <p>{copy["projects-listening-count"]}</p>
        </details>
        <p>{copy["projects-listening-result"]}</p>
      </footer>
    </div>
  );
}
