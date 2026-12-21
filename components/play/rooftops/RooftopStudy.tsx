import type { CSSProperties, ReactNode } from "react";
import { studyCopy } from "@/lib/play-project-copy";
import { SITE_COPY } from "@/lib/copy";
import { studyHref, type SideProject, type StudyId } from "@/lib/play-side-projects";
import samples from "@/content/presentation/play-projects.v1.json";
import { roomDirectoryHref } from "../room-platform/room-entry-policy";
import { skySignal, type SkySignal } from "./sky-signal";
import { ReabdFilms } from "./ReabdFilms";
import { PedalPartner } from "./Vex";
import { NaviWatch, HomePi } from "./PracticeTools";
import { Archive } from "./Archive";
import { FlowFrame } from "./FlowBlock";
import { Orbit } from "./Orbit";
import { CedarTrace, HeroHold, Ridgeway } from "./Comparisons";
import { Chords, Listening } from "./Guitar";
import { Station } from "./Station";
import { Sunrise } from "./Etch";
import { builds } from "./Commander.deck";
import { Lantern, Namecode } from "./Tabletop";
import styles from "./Projects.module.css";

const copy = SITE_COPY.play;
const { cedar, road } = samples;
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
  "three-keys": ReabdFilms,
  "cedar-trace": CedarTrace,
  ridgeway: Ridgeway,
  namecode: Namecode,
  "lantern-crew": Lantern,
  "psp-listings": Archive,
} as const satisfies Record<StudyId, (props: { standalone: boolean }) => React.JSX.Element>;

const destinations: Partial<Record<StudyId, [string, string]>> = {
  naviwatch: ["https://naviwatch-research.anish-shah-emails.workers.dev/#watch", copy["projects-navi-guide"]],
  "home-pi": ["https://github.com/ash0ts/home-pi/blob/phone-kit-v3/docs/guide/README.md", copy["projects-pi-guide"]],
  "at-the-station": ["https://github.com/ash0ts/quizumi", copy["projects-quiz-guide"]],
  "chord-positions": ["https://github.com/ash0ts/tab-to-pitch/blob/main/docs/demo.md", copy["projects-tab-guide"]],
  "drop-d": ["/work/when-a-plausible-tab-is-wrong-toraneko-evidence-level-analysis", copy["projects-toraneko-story"]],
  "cedar-trace": ["https://github.com/ash0ts/gi-scenario-studio/blob/main/docs/guided-example.md", copy["projects-cedar-guide"]],
  ridgeway: [road.href, copy["projects-eco-source"]],
};

const related: Partial<Record<StudyId, StudyId>> = {
  "drop-d": "chord-positions", "chord-positions": "drop-d",
  "cedar-trace": "ridgeway", ridgeway: "cedar-trace",
};

const evidence: Partial<Record<StudyId, [string, string]>> = {
  "cedar-trace": [cedar.href, copy["projects-gi-source"]],
};

// One example per light at a time. The standard directory uses the very same
// markup and controls, with native links in place of the in-room switch.
export function RooftopStudy({ project, current, change, onSignal, standalone = false, audioControl, children }: {
  project: Pick<SideProject, "light" | "studies">;
  current: StudyId;
  change?: (id: StudyId) => void;
  onSignal?: (signal: SkySignal) => void;
  standalone?: boolean;
  audioControl?: ReactNode;
  children?: ReactNode;
}) {
  const Example = exhibits[current];
  const source = standalone && destinations[current];
  const other = standalone && related[current];
  const proof = standalone && evidence[current];
  const flow = current === "orbit" || current === "hero-hold";
  const companion = !flow && project.studies.find(id => id !== current);
  const links = (
    <div className={styles.actions}>
      {current !== "psp-listings" && !standalone && (
        <a href={studyHref(current)} data-project-page>
          {copy["projects-open-page"]}<span aria-hidden="true">→</span>
        </a>
      )}
      {source && <a href={source[0]} target="_blank" rel="noopener noreferrer">
        {source[1]} <span aria-hidden="true">↗</span>
      </a>}
      {proof && <a href={proof[0]} target="_blank" rel="noopener noreferrer">
        {proof[1]} <span aria-hidden="true">↗</span>
      </a>}
      {other && <a href={studyHref(other)}>
        {current === "cedar-trace" ? copy["projects-cedar-other"] :
          current === "ridgeway" ? copy["projects-eco-other"] : studyCopy(other).tool} <span aria-hidden="true">→</span>
      </a>}
      {companion && <a href={studyHref(companion)} onClick={change ? event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        change(companion);
      } : undefined}>
        {studyCopy(companion).control} <span aria-hidden="true">→</span>
      </a>}
    </div>
  );
  return (
    <article id="rooftop" className={styles.project} data-study={current}
      onChange={onSignal ? event => {
        const input = event.target;
        if (!(input instanceof HTMLInputElement) || !input.dataset.skyValue) return;
        const { skyValue, skyOff } = input.dataset;
        if (current === "namecode" && input.type === "checkbox" && input.checked) {
          // Confirming a guess hides the checkbox. Keep focus inside the game.
          input.form?.querySelector<HTMLButtonElement>('button[type="reset"]')?.focus();
        }
        const deck = input.closest("[data-lantern-deck]");
        if (deck) {
          const state = Number(!!deck.querySelector("#lantern-support:checked")) + 2 * Number(!!deck.querySelector("#lantern-watch:checked"));
          onSignal(skySignal(current, builds[state].curve.join("")));
          return;
        }
        onSignal(skySignal(current, !input.checked && skyOff ? skyOff : skyValue));
      } : undefined}
      onPlayCapture={onSignal ? event => {
        const audio = event.target;
        if (audio instanceof HTMLAudioElement && audio.dataset.skyValue) {
          onSignal(skySignal(current, audio.dataset.skyValue));
        }
      } : undefined}
      style={{ "--accent": project.light } as CSSProperties} aria-labelledby="rooftop-title">
      {standalone && (
        <nav className={styles.tools} aria-label={studyCopy(current).title}>
          <a href={roomDirectoryHref("")}><span aria-hidden="true">←</span> {copy["room-directory-control"]}</a>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/play/projects">{copy["projects-index"]} <span aria-hidden="true">↗</span></a>
          {audioControl}
        </nav>
      )}
      <div key={current} className={styles.exhibition} data-exhibition>
        {flow ? (
          <FlowFrame standalone={standalone} current={current} change={change}>
            <Example standalone={standalone} />
          </FlowFrame>
        ) : (
          <Example standalone={standalone} onChoice={onSignal ? (value: string) => onSignal(skySignal(current, value)) : undefined} />
        )}
        {(!standalone || source || companion) && links}
      </div>
      {children}
    </article>
  );
}
