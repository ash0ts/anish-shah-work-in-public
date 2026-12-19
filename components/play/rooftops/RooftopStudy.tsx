import type { CSSProperties, ReactNode } from "react";
import { studyCopy, studyNote } from "@/lib/play-project-copy";
import { SITE_COPY } from "@/lib/copy";
import { SKYLINE_ORDER, studyHref, type SideProject, type StudyId } from "@/lib/play-side-projects";
import samples from "@/content/presentation/play-projects.v1.json";
import { roomDirectoryHref } from "../room-platform/room-entry-policy";
import { skySignal, type SkySignal } from "./sky-signal";
import { films } from "./Reabd.films";
import { NaviWatch, PedalPartner, HomePi, Refinger } from "./PracticeTools";
import { Archive } from "./Archive";
import { Orbit } from "./Orbit";
import { CedarTrace, HeroHold, Ridgeway } from "./Comparisons";
import { Chords, Listening } from "./Guitar";
import { Keys, Station, Sunrise } from "./Studies";
import { builds } from "./Commander.deck";
import { Lantern, Namecode } from "./Tabletop";
import styles from "./Projects.module.css";

const copy = SITE_COPY.play;
const { cedar, road, hold } = samples;
const exhibits = {
  naviwatch: NaviWatch,
  "pedal-partner": PedalPartner,
  "home-pi": HomePi,
  "at-the-station": Station,
  "chord-positions": Chords,
  "drop-d": Listening,
  "hero-hold": HeroHold,
  orbit: Orbit,
  sunrise: Sunrise,
  "three-keys": Keys,
  "cedar-trace": CedarTrace,
  ridgeway: Ridgeway,
  namecode: Namecode,
  "lantern-crew": Lantern,
  "psp-listings": Archive,
} as const satisfies Record<StudyId, () => React.JSX.Element>;

const destinations: Partial<Record<StudyId, [string, string]>> = {
  naviwatch: ["https://naviwatch-research.anish-shah-emails.workers.dev/#watch", copy["projects-navi-guide"]],
  "home-pi": ["https://github.com/ash0ts/home-pi/blob/phone-kit-v3/docs/guide/README.md", copy["projects-pi-guide"]],
  "at-the-station": ["https://github.com/ash0ts/quizumi", copy["projects-quiz-guide"]],
  "chord-positions": ["https://github.com/ash0ts/tab-to-pitch/blob/main/docs/guitar-homework-demo.md", copy["projects-tab-guide"]],
  "drop-d": ["/work/when-a-plausible-tab-is-wrong-toraneko-evidence-level-analysis", copy["projects-toraneko-story"]],
  "hero-hold": ["https://github.com/ash0ts/flowblock/blob/main/docs/verification.md", copy["projects-hero-guide"]],
  orbit: ["https://github.com/ash0ts/flowblock", copy["projects-orbit-guide"]],
  sunrise: ["/assets/play/projects/etch/dense.webp", copy["projects-etch-print"]],
  "cedar-trace": ["https://github.com/ash0ts/gi-scenario-studio/blob/main/docs/guided-example.md", copy["projects-cedar-guide"]],
  ridgeway: [road.href, copy["projects-eco-source"]],
  "psp-listings": ["https://myrient-memorial.vercel.app/", copy["projects-memorial-link"]],
};

const evidence: Partial<Record<StudyId, [string, string]>> = {
  "hero-hold": [hold.href, copy["projects-flow-source"]],
  "cedar-trace": [cedar.href, copy["projects-gi-source"]],
  sunrise: ["/assets/play/projects/dense.png", copy["projects-etch-proof"]],
};

function FilmNotes() {
  return (
    <section className={styles.notes} id="cue-notes">
      <h2>{copy["projects-notes-heading"]}</h2>
      <p>{copy["projects-keys-context"]}</p>
      <ol>{films.map(({ key: n }) => (
        <li key={n}>
          <strong lang={n === 4 ? "ja" : undefined}>{copy[`projects-song-${n}`]}</strong>
          <p>{copy[`projects-direction-${n}`]}</p>
        </li>
      ))}</ol>
    </section>
  );
}

// One example per light at a time. The standard directory uses the very same
// markup and controls, with native links in place of the in-room switch.
export function RooftopStudy({ project, current, change, onSignal, standalone = false, children }: {
  project: Pick<SideProject, "light" | "studies">;
  current: StudyId;
  change?: (id: StudyId) => void;
  onSignal?: (signal: SkySignal) => void;
  standalone?: boolean;
  children?: ReactNode;
}) {
  const Example = exhibits[current];
  const { title, description, story, tool, result } = studyCopy(current);
  const Heading = standalone ? "h1" : "h2";
  const source = destinations[current];
  const proof = standalone && evidence[current];
  const companion = project.studies.find(id => id !== current);
  const note = current !== "three-keys" && current !== "psp-listings" ? studyNote(current) : null;
  const detail = current === "three-keys" ? ["#screening", standalone ? copy["projects-keys-notes"] : copy["projects-reabd-handoff"]] :
    current === "psp-listings" ? ["#psp-directory", copy["projects-psp-browse"]] : ["#project-note", note!.heading];
  const position = SKYLINE_ORDER.indexOf(current);
  const next = SKYLINE_ORDER[(position + 1) % SKYLINE_ORDER.length];
  return (
    <article id="rooftop" className={styles.project} data-study={current}
      onChange={onSignal ? event => {
        const input = event.target;
        if (!(input instanceof HTMLInputElement) || !input.dataset.skyValue) return;
        const { skyValue, skyCount, skyOff } = input.dataset;
        const deck = input.closest("[data-lantern-deck]");
        if (deck) {
          const state = Number(!!deck.querySelector("#lantern-support:checked")) + 2 * Number(!!deck.querySelector("#lantern-watch:checked"));
          onSignal(skySignal(current, builds[state].curve.join("")));
          return;
        }
        onSignal(skySignal(current, !input.checked && skyOff ? skyOff : skyValue, Number(skyCount)));
      } : undefined}
      onPlayCapture={onSignal ? event => {
        const audio = event.target;
        if (audio instanceof HTMLAudioElement && audio.dataset.skyValue) {
          onSignal(skySignal(current, audio.dataset.skyValue));
        }
      } : undefined}
      style={{ "--accent": project.light } as CSSProperties} aria-labelledby="rooftop-title">
      {standalone && (
        <nav className={styles.tools} aria-label={title}>
          <a href={roomDirectoryHref("")}><span aria-hidden="true">←</span> {copy["room-directory-control"]}</a>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/play/projects">{copy["projects-index"]} <span aria-hidden="true">↗</span></a>
        </nav>
      )}
      <div key={current} className={styles.body}>
        <div className={styles.sleeve}>
          <header>
            <div className={styles.byline}>
              <span aria-hidden="true">{String(position + 1).padStart(2, "0")}</span>
              {tool}
            </div>
            <Heading id="rooftop-title">{title}</Heading>
            <p>{story}</p>
          </header>
          <div className={styles.links}>
            {(!standalone || !note) && (
              <a href={(standalone ? "" : studyHref(current)) + detail[0]} data-project-page>
                {detail[1]}<span aria-hidden="true">→</span>
              </a>
            )}
            {standalone && current === "three-keys" && <a href="#cue-notes">
              {copy["projects-notes-heading"]} <span aria-hidden="true">↓</span>
            </a>}
            {current === "pedal-partner" && <a href={(standalone ? "" : studyHref(current)) + "#refinger"}>
              {copy["projects-pedal-companion"]} <span aria-hidden="true">→</span>
            </a>}
            {source && <a href={source[0]} target="_blank" rel="noopener noreferrer">
              {source[1]} <span aria-hidden="true">↗</span>
            </a>}
            {proof && <a href={proof[0]} target="_blank" rel="noopener noreferrer">
              {proof[1]} <span aria-hidden="true">↗</span>
            </a>}
            {companion && <a href={studyHref(companion)} onClick={change ? event => {
              if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              change(companion);
            } : undefined}>
              {studyCopy(companion).control} <span aria-hidden="true">→</span>
            </a>}
          </div>
        </div>
        <div className={styles.desk}>
          <div className={styles.example}>
            <p className={styles.prompt}>{description}</p>
            <Example standalone={standalone} />
            {current !== "three-keys" && <p className={styles.result}>{result}</p>}
          </div>
        </div>
      </div>
      {standalone && current === "three-keys" && <FilmNotes />}
      {standalone && note && (
        <section className={styles.note} id="project-note">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img loading="lazy" width="800" height="500" alt="" src={`/assets/play/projects/plates/${current}.jpg`} />
          <div>
            <h2>{note.heading}</h2>
            <p>{note.detail}</p>
            <p>{note.reason}</p>
          </div>
        </section>
      )}
      {standalone && current === "pedal-partner" && <Refinger />}
      {children}
      {standalone && <a className={styles.next} href={studyHref(next)} rel="next">
        <span>{copy["projects-companion"]}</span>
        <strong>{studyCopy(next).tool} · {studyCopy(next).title} <span aria-hidden="true">→</span></strong>
      </a>}
    </article>
  );
}
