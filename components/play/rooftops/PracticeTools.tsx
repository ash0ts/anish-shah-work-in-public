import type { ReactNode } from "react";
import { SITE_COPY } from "@/lib/copy";
import styles from "./PracticeTools.module.css";

const copy = SITE_COPY.play;

function Switch({
  legend, first, second, children,
}: {
  legend: string;
  first: [string, string];
  second: [string, string];
  children: ReactNode;
}) {
  const [a, b] = [first[0], second[0]];
  return (
    <fieldset className={styles.instrument}>
      <legend>{legend}</legend>
      <input type="radio" name={a} id={a} data-sky-value="0" defaultChecked />
      <label htmlFor={a}>{first[1]}</label>
      <input type="radio" name={a} id={b} data-sky-value="1" className={styles.change} />
      <label htmlFor={b}>{second[1]}</label>
      <div className={styles.display}>{children}</div>
    </fieldset>
  );
}

function Reading({ before, after }: { before: string; after: string }) {
  return (
    <span role="status">
      <span className={styles.before}>{before}</span>
      <span className={styles.after}>{after}</span>
    </span>
  );
}

// Schematic speech envelope. The mic opens at the same point in both takes.
const voice = [4,9,14,11,7,3,5,13,8,2,3,6,4,2,2,4,6,9,5,7,4,3,5,3,1,1,1,2,10,9,6,9,4,5,2,2,4,7,9,8,4,7,3,2,1]
  .map((height, i) => `M${i * 4} ${18 - height}v${height * 2}`).join("");

export function NaviWatch() {
  return (
    <Switch legend={copy["projects-navi-speech"]}
      first={["navi-now", copy["projects-navi-now"]]} second={["navi-cue", copy["projects-navi-cue"]]}>
      <div className={styles.navi}>
        <div className={styles.watch}>
          <svg viewBox="0 0 180 216" aria-hidden="true">
            <defs>
              <linearGradient id="navi-bezel" x2="1" y2="1">
                <stop stopColor="#b0bdc8" /><stop offset=".38" stopColor="#465265" />
                <stop offset=".62" stopColor="#202633" /><stop offset="1" stopColor="#82898c" />
              </linearGradient>
            </defs>
            <path fill="#2a364b" d="M49 0h82v216H49z"/>
            <path stroke="#141d2d" strokeWidth="5" strokeDasharray="3 5" d="M58 0H122M58 10H122M58 206H122M58 216H122" />
            <path fill="#45546c" stroke="#6e7e92" d="M30 70 44 14h92l14 56v76l-14 56H44l-14-56Z" />
            <path d="M3 89v38m166 8-5 15M10 67l-5 14m5 68-5-14" stroke="#84919e" strokeWidth="6"/>
            <path d="m165 68 6 15" stroke="#ff9564" strokeWidth="8" />
            <circle cx="90" cy="108" r="85" fill="url(#navi-bezel)" stroke="#0a1019" strokeWidth="2"/>
            <circle cx="90" cy="108" r="78" fill="#141e2d"/>
            <circle cx="90" cy="108" r="73" fill="#040d15" stroke="#78869a" strokeWidth="4"
              pathLength="60" strokeDasharray=".18 .82"/>
            <circle cx="90" cy="108" r="73" fill="none" stroke="#d8dfe5" strokeWidth="6"
              pathLength="12" strokeDasharray=".07 .93"/>
            <circle cx="90" cy="108" r="62" fill="none" className={styles.gauge} strokeWidth="6"
              pathLength="80" strokeDasharray="9 1" transform="rotate(-88 90 108)" />
          </svg>
          <div className={styles.dial}>
            <span>{copy["projects-navi-retained"]}</span>
            <strong><Reading before="0/8" after="8/8" /></strong>
          </div>
        </div>
        <div className={styles.mic}>
          <span>{copy["projects-navi-delay"]}</span>
          <svg viewBox="0 0 232 36" aria-hidden="true">
            <rect width="44" height="36" fill="#fe9d7040" />
            <path d="M0 18H232" stroke="#5f6d7b"/>
            <path className={styles.voice} d={voice} stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M44 0V36m-4-36h8l-4 5Z" stroke="#ffac8a" fill="#ffac8a" />
          </svg>
          <p><Reading before={copy["projects-navi-clipped"]} after={copy["projects-navi-complete"]} /></p>
        </div>
      </div>
    </Switch>
  );
}

const pluck = "M0 0h4" + [62, 54, 46, 39, 33, 28, 24, 20, 17, 14, 12, 10, 8, 7, 6, 5]
  .map((amplitude, i) => `q3 ${i % 2 ? amplitude : -amplitude} 6 0`).join("");

export function PedalPartner() {
  return (
    <Switch legend={copy["projects-pedal-phrase"]}
      first={["pedal-hold", copy["projects-pedal-hold"]]} second={["pedal-pluck", copy["projects-pedal-pluck"]]}>
      <div className={styles.pedal}>
        <div className={styles.meter}>
          <div className={styles.notes}>
            {["E", "G", "B", "B"].map((note, i) => <b key={i}>{note}</b>)}
          </div>
          <svg viewBox="0 0 400 74" aria-hidden="true">
            <path d="M0 37H400M100 0V74M200 0V74M300 0V74" stroke="#547170" strokeDasharray="3 4" />
            {/* Four slots, three attacks. A held string only decays in the last slot. */}
            <g fill="none" stroke="currentColor" strokeWidth="2.4">
              {[0, 100, 200, 300].map(x => (
                <path key={x} className={x === 300 ? styles.attack : undefined} transform={`translate(${x} 37)`}
                  d={pluck} />
              ))}
              <path className={styles.tail} d="M300 37q6 5 12 0t12 0 14 0 14 0 16 0 16 0 16 0" />
            </g>
          </svg>
        </div>
        <div className={styles.counter}>
          <strong><Reading before="3/4" after="4/4" /></strong>
          <Reading before={copy["projects-pedal-sustain"]} after={copy["projects-pedal-attack"]} />
        </div>
      </div>
    </Switch>
  );
}

export function HomePi() {
  return (
    <Switch legend={copy["projects-pi-inbox"]}
      first={["pi-arrive", copy["projects-pi-arrive"]]} second={["pi-missed", copy["projects-pi-missed"]]}>
      <div className={styles.receiver}>
        <div className={styles.clock}>
          <span>{copy["projects-pi-receiver"]}</span><time>08:16</time>
        </div>
        <svg className={styles.radio} viewBox="0 0 400 86" aria-hidden="true">
          <path fill="#202c46" d="M0 66 46 53l43 14 48-11 41 11 55-17 47 13 77-10 43 13v20H0Z" />
          <path fill="#101f35" d="M0 79 37 66l56 9 34-9 72 12 54-7 39 6 72-13 36 9v13H0Z" />
          <path d="M29 80V47l28-22 27 22v33Z" fill="#374d61" stroke="#8babb8" strokeWidth="2" />
          <path d="M23 50 57 22l34 28M75 35V21h5v18" fill="none" stroke="#e6f0ea" strokeWidth="4"/>
          <path d="M39 57h10v11H39zM60 54h14v26H60Z" fill="#ffcf86" />
          <path d="M90 40H310" stroke="currentColor" strokeDasharray="4 5" strokeWidth="1.7" />
          <path d="M332 80 350 30l18 50m-33-8 25-14h-20l25 14" fill="none" stroke="#c3d1df" strokeWidth="2.5" />
          <path d="M330 10q-20 18 0 39m8-31q-12 10 0 23m32-31q20 18 0 39m-8-31q12 10 0 23"
            fill="none" stroke="currentColor" strokeWidth="2.6" />
          <circle cx="350" cy="30" r="5" fill="currentColor" />
        </svg>
        <div className={styles.arrivals}>
          {["08:00","08:05","08:10","08:15"].map(time => <time key={time}>{time}</time>)}
        </div>
        <Reading before={copy["projects-pi-okay"]} after={copy["projects-pi-alert"]} />
      </div>
    </Switch>
  );
}

// Low E to high E. Moving to the next thicker string adds five frets,
// except across G and B where the same pitch moves by four frets.
const frets = ["×02220", "57765×"] as const;

export function Refinger() {
  return (
    <section id="refinger" className={styles.refinger}>
      <div>
        <h2>{copy["projects-refinger-heading"]}</h2>
        <p>{copy["projects-refinger-explanation"]}</p>
      </div>
      <Switch legend={copy["projects-refinger-position"]}
        first={["refinger-open", copy["projects-refinger-open"]]} second={["refinger-fifth", copy["projects-refinger-fifth"]]}>
        <svg className={styles.neck} aria-hidden="true" viewBox="0 0 400 168">
          <rect x="45" width="355" height="168" fill="#473236" />
          {[3, 5, 7].map(i => <circle key={i} cx={i * 47 + 21} cy="84" r="5" fill="#af8b6f"/>)}
          {[1,2,3,4,5,6,7].map(i => <path key={i} d={`M${45 + i * 47} 0v168`} stroke="#987973" strokeWidth="2" />)}
          <path d="M45 0v168" stroke="#e9dabc" strokeWidth="6" />
          {[0,1,2,3,4,5].map(i => <path key={i} d={`M0 ${14 + i * 28}h400`} stroke="#edcda8" strokeWidth={1 + i * .45} />)}
          {["A2", "E3", "A3", "C♯4", "E4"].map((pitch, i) => (
            <g key={pitch}>
              {frets.map((tab, side) => {
                const x = 21 + 47 * Number(tab[i + 1 - side]);
                const y = 126 - 28 * (i - side);
                return (
                  <g key={tab} className={side ? styles.after : styles.before} transform={`translate(${x} ${y})`}>
                    <rect x="-20" y="-12" width="40" height="24" rx="12" fill="var(--accent)" />
                    <text textAnchor="middle" y="5" fill="var(--ground)">{pitch}</text>
                  </g>
                );
              })}
            </g>
          ))}
        </svg>
        <div className={styles.tab}>
          {copy["projects-refinger-tab"]}
          <strong><Reading before={frets[0]} after={frets[1]} /></strong>
        </div>
      </Switch>
    </section>
  );
}
