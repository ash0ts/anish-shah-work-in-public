import { Fragment } from "react";
import { SITE_COPY } from "@/lib/copy";
import { EtchProof } from "./EtchProof";
import styles from "./Etch.module.css";

const copy = SITE_COPY.play;
// Counted by word in each Etch SVG. The derived contour artwork retains
// those counts and mask extents. Both sets of files are pinned in the test.
const prints = [
  { id: "minimal", sun: 6, peak: 11, wave: 5 },
  { id: "balanced", sun: 10, peak: 20, wave: 12 },
  { id: "dense", sun: 24, peak: 44, wave: 22 },
] as const;
const regions = ["sun", "peak", "wave"] as const;

// The procedural sample in Etch's backend/compare.py (eb3c775). Trace the
// same 400 × 360 masks in their input gray levels, before ink or type.
const lake = Array.from({ length: 101 }, (_, i) => {
  const x = i * 4;
  return `${x},${(268 + 5 * Math.sin(x / 24)).toFixed(2)}`;
}).join(" ");

function Landscape({ description }: { description?: string }) {
  return (
    <svg viewBox="0 0 400 360" width="400" height="360"
      role={description ? "img" : undefined} aria-label={description} aria-hidden={description ? undefined : true}>
      <rect width="400" height="360" fill="#fff" />
      <circle cx="208" cy="104" r="84" fill="#ccc" />
      <path d="M0 173.08 86 106 211.13 203.6 312 134 400 194.72V252H0Z" fill="#585858" />
      <polygon points={`${lake} 400,321 200,345 0,321`} fill="#9e9e9e" />
    </svg>
  );
}

export function Sunrise({ standalone = false }: { standalone?: boolean } = {}) {
  const Heading = standalone ? "h1" : "h2";
  return (
    <div className={styles.gallery}>
      <div className={styles.press}>
        <div className={styles.imprint}>
          <span>{copy["projects-etch"]}</span>
          <span>{copy["projects-etch-edition"]}</span>
        </div>
        <header className={styles.intro}>
          <Heading id="rooftop-title" className={styles.title}>{copy["projects-sunrise"]}</Heading>
          <p>{copy["projects-sunrise-intro"]}</p>
        </header>
        <label className={styles.compare} htmlFor="etch-split">
          <Landscape description={copy["projects-etch-source-alt"]} />
          <span>
            <small>{copy["projects-etch-source"]}</small>
            <input type="checkbox" id="etch-split" aria-label={copy["projects-etch-split"]} />
            {copy["projects-etch-split"]}
          </span>
        </label>
        <EtchProof dividerLabel={copy["projects-etch-divider"]} source={<Landscape />}>
          {prints.map(print => (
            <figure key={print.id} data-print={print.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={styles.scatter} width="400" height="360" loading="lazy"
                alt={copy["projects-sunrise-alt"]} src={`/assets/play/projects/${print.id}.png`} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={styles.curved} width="1200" height="1080" loading="lazy"
                alt={copy["projects-etch-contour-alt"]} src={`/assets/play/projects/etch/${print.id}.webp`} />
            </figure>
          ))}
        </EtchProof>
        <fieldset className={styles.zoom}>
          <legend>{copy["projects-etch-zoom"]}</legend>
          <input type="radio" name="etch-detail" id="etch-full" value="full" defaultChecked />
          <label htmlFor="etch-full">{copy["projects-etch-full"]}</label>
          {regions.map(region => {
            const id = region === "wave" ? "etch-lake" : `etch-${region}`;
            return (
              <Fragment key={region}>
                <input type="radio" name="etch-detail" id={id} value={region} />
                <label htmlFor={id}>
                  {copy[`projects-etch-${region}`]}
                  {prints.map(print => (
                    <span key={print.id} data-count={print.id}>×{print[region]}</span>
                  ))}
                </label>
              </Fragment>
            );
          })}
        </fieldset>
        <div className={styles.settings}>
          <fieldset className={styles.density}>
            <legend>{copy["projects-density"]}</legend>
            {prints.map(({ id, sun, peak, wave }, index) => (
              <Fragment key={id}>
                <input type="radio" name="density" id={id} value={id}
                  data-sky-value={index} defaultChecked={id === "balanced"} />
                <label htmlFor={id} title={copy[`projects-${id}`]}>
                  {sun + peak + wave} <span>{copy["projects-etch-words"]}</span>
                </label>
              </Fragment>
            ))}
          </fieldset>
          <fieldset className={styles.treatment}>
            <legend>{copy["projects-etch-treatment"]}</legend>
            {(["original", "contour"] as const).map(mode => (
              <Fragment key={mode}>
                <input type="radio" name="etch-treatment" id={`etch-${mode}`} value={mode} defaultChecked={mode === "contour"} />
                <label htmlFor={`etch-${mode}`}>{copy[`projects-etch-${mode}`]}</label>
              </Fragment>
            ))}
          </fieldset>
          <p className={styles.note} aria-live="polite">
            <span className={styles.scatter}>{copy["projects-etch-scatter-note"]}</span>
            <span className={styles.curved}>{copy["projects-etch-contour-note"]}</span>
          </p>
        </div>
      </div>
    </div>
  );
}
