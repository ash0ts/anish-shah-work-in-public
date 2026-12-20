import { Fragment } from "react";
import { SITE_COPY } from "@/lib/copy";
import styles from "./Station.module.css";

const copy = SITE_COPY.play;
const particles = ["ni", "de", "wo"] as const;

export function Station({ standalone = false } = {}) {
  const Heading = standalone ? "h1" : "h2";
  return (
    <div className={styles.station}>
      <header>
        <div>
          <span>{copy["projects-station-tools"]}</span>
          <Heading id="rooftop-title">{copy["projects-station"]}</Heading>
        </div>
        <p>{copy["projects-station-intro"]}</p>
      </header>
      <fieldset className={styles.platform}>
        <legend>{copy["projects-station-language"]}</legend>
        {(["ja", "en", "both", "hide"] as const).map(lang => (
          <Fragment key={lang}>
            <input type="radio" id={lang} name="subtitles" defaultChecked={lang === "both"} />
            <label htmlFor={lang}>{copy[`projects-station-${lang}`]}</label>
          </Fragment>
        ))}
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt={copy["projects-station-scene"]} width="800" height="500"
            src="/assets/play/projects/plates/at-the-station.jpg" loading="lazy" />
          <figcaption>
            <p lang="ja">{copy["projects-station-question"]}</p>
            <p lang="en">{copy["projects-station-translation"]}</p>
          </figcaption>
        </figure>
      </fieldset>
      <fieldset className={styles.ticket}>
        <legend>{copy["projects-station-particle"]}</legend>
        <p className={styles.instruction}>{copy["projects-station-try"]}</p>
        {particles.map((particle, i) => (
          <Fragment key={particle}>
            <input type="radio" name="particle" data-sky-value={i} id={`particle-${i}`} />
            <label lang="ja" htmlFor={`particle-${i}`}>{copy[`projects-station-${particle}-label`]}</label>
          </Fragment>
        ))}
        <div className={styles.reply}>
          <p lang="ja">
            {copy["projects-station-before"]}
            <span className={styles.gap}>
              <span lang="en" aria-label={copy["projects-station-blank"]}>＿</span>
              {particles.map(particle => <span key={particle}>{copy[`projects-station-${particle}-label`]}</span>)}
            </span>
            {" "}{copy["projects-station-after"]}
          </p>
          <p>{copy["projects-station-meaning"]}</p>
        </div>
        <div className={styles.response} role="status">
          <p>{copy["projects-station-ni"]}</p>
          <p>{copy["projects-station-correct"]}</p>
          <p>{copy["projects-station-wo"]}</p>
        </div>
      </fieldset>
    </div>
  );
}
