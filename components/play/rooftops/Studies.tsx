import { Fragment } from "react";
import { SITE_COPY } from "@/lib/copy";
import { ReabdFilms } from "./ReabdFilms";
import { Reabd } from "./Reabd";
import reabd from "./Reabd.module.css";
import styles from "./Projects.module.css";

const copy = SITE_COPY.play;

export function Station() {
  return (
    <div className={styles.station}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt="" width="800" height="500" className={styles.train}
        src="/assets/play/projects/plates/at-the-station.jpg" loading="lazy" />
      <fieldset className={styles.choices}>
        <legend>{copy["projects-station-language"]}</legend>
        {(["ja", "en"] as const).map(lang => (
          <Fragment key={lang}>
            <input type="radio" id={lang} name="subtitles" defaultChecked={lang === "ja"} />
            <label htmlFor={lang}>{copy[`projects-station-${lang}`]}</label>
            <p lang={lang}>{copy[lang === "ja" ? "projects-station-question" : "projects-station-translation"]}</p>
          </Fragment>
        ))}
      </fieldset>
      <p lang="ja">{copy["projects-station-reply"]}</p>
      <p>{copy["projects-station-meaning"]}</p>
      <fieldset className={styles.choices}>
        <legend>{copy["projects-station-particle"]}</legend>
        {["に","で","を"].map((particle, i) => (
          <Fragment key={particle}>
            <input type="radio" name="particle" data-sky-value={i} id={`particle-${i}`} />
            <label lang="ja" htmlFor={`particle-${i}`}>{particle}</label>
            <p role="status">{copy[particle === "で" ? "projects-station-correct" : "projects-station-retry"]}</p>
          </Fragment>
        ))}
      </fieldset>
    </div>
  );
}

export { Sunrise } from "./Etch";

const keys = ["01-F4", "02-A4", "03-E5"].map(id => ({ id, label: id.slice(3) }));

export function Keys({ standalone = false }: { standalone?: boolean } = {}) {
  const CueHeading = standalone ? "h2" : "h3";
  return (
    <>
      <ReabdFilms />
      <CueHeading className={reabd.cueTitle}>{copy["projects-reabd-cue-title"]}</CueHeading>
      <p className={reabd.explanation}>{copy["projects-keys-result"]}</p>
      <Reabd />
      <details className={reabd.instrument}>
        <summary>{copy["projects-reabd-keyboard"]}</summary>
        <p>{copy["projects-reabd-stills"]}</p>
        <Keyboard />
      </details>
    </>
  );
}

function Keyboard() {
  return (
    <fieldset className={styles.choices}>
      <legend>{copy["projects-pitch"]}</legend>
      {keys.map(({ id, label }, index) => (
        <Fragment key={id}>
          <input type="radio" name="pitch" data-sky-value={index} id={id} defaultChecked={index === 0} />
          <label htmlFor={id}>{label}</label>
          {/* Fixed local art is already sized. Preserve the exact study pixels. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img loading="lazy" width={1200} height={720}
            alt={copy["projects-keys-alt"]}
            src={`/assets/play/projects/${id}.png`} />
        </Fragment>
      ))}
    </fieldset>
  );
}
