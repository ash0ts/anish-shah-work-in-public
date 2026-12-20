/* eslint-disable @next/next/no-img-element -- fixed CAD projections and 240px firmware captures */
import { Fragment } from "react";
import { SITE_COPY } from "@/lib/copy";
import { VexTurntable } from "./VexTurntable";
import styles from "./Vex.module.css";

const copy = SITE_COPY.play;
const views = ["object", "screen", "inside", "jacks"] as const;
const modes = [
  ["pet", "listening_riff", "display"],
  ["tune", "tuner_in_tune", "tuning"],
  ["bend", "drill_bend", "practice"],
  ["level", "levelup_banner", "reward"],
] as const;

function Display() {
  return (
    <fieldset className={styles.modes}>
      <legend>{copy["projects-pedal-modes"]}</legend>
      {modes.map(([mode, image, message], i) => (
        <Fragment key={mode}>
          <input id={`vex-${mode}`} type="radio" name="vex-mode" data-sky-value={mode} defaultChecked={!i} />
          <label htmlFor={`vex-${mode}`}>{copy[`projects-pedal-${mode}`]}</label>
          <figure>
            <img src={`/assets/play/projects/vex/${image}.png`} alt="" width={240} height={240} loading="lazy" />
            <figcaption>{copy[`projects-pedal-${message}`]}</figcaption>
          </figure>
        </Fragment>
      ))}
    </fieldset>
  );
}

export function PedalPartner({ standalone, onChoice }: { standalone: boolean; onChoice?: (value: string) => void }) {
  const Heading = standalone ? "h1" : "h2";
  return (
    <div className={styles.exhibit}>
      <div className={styles.studio}>
        <div className={styles.strip}>
          <strong>{copy["side-project-pedal-partner-name"]}</strong>
          <span>{copy["projects-pedal-status"]}</span>
        </div>
        <div className={styles.product}>
          <Heading id="rooftop-title">{copy["projects-pedal"]}</Heading>
          <p>{copy["projects-pedal-intro"]}</p>
        </div>
        <fieldset className={styles.gallery}>
          <legend>{copy["projects-pedal-look"]}</legend>
          {views.map((view, i) => (
            <Fragment key={view}>
              <input id={`vex-${view}`} type="radio" name="vex-view" data-sky-value={view} defaultChecked={!i} />
              <label htmlFor={`vex-${view}`}>{copy[`projects-pedal-${view}`]}</label>
            </Fragment>
          ))}
          <div className={styles.art}>
            <VexTurntable onChoice={onChoice} />
            <Display />
            <figure className={styles.exploded}>
              <img alt={copy["projects-pedal-cutaway-alt"]} src="/assets/play/projects/vex/inside.webp" width={1280} height={1280} loading="lazy" />
              <figcaption>{copy["projects-pedal-cutaway"]}</figcaption>
            </figure>
            <figure className={styles.ports}>
              <img alt={copy["projects-pedal-ports-alt"]} src="/assets/play/projects/vex/angle-07.webp" width={704} height={704} loading="lazy" />
              <figcaption>{copy["projects-pedal-ports"]}</figcaption>
            </figure>
          </div>
        </fieldset>
      </div>
    </div>
  );
}
