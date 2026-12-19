import { Fragment } from "react";
import { SITE_COPY } from "@/lib/copy";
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

export function Sunrise() {
  return (
    <div className={styles.gallery}>
      <div className={styles.press}>
        <fieldset className={styles.treatment}>
          <legend>{copy["projects-etch-treatment"]}</legend>
          <input type="radio" name="etch-treatment" id="etch-original" value="original" />
          <label htmlFor="etch-original">{copy["projects-etch-original"]}</label>
          <input type="radio" name="etch-treatment" id="etch-contour" value="contour" defaultChecked />
          <label htmlFor="etch-contour">{copy["projects-etch-contour"]}</label>
        </fieldset>
        <fieldset className={styles.density}>
          <legend>{copy["projects-density"]}</legend>
          {prints.map(({ id, sun, peak, wave }, index) => (
            <Fragment key={id}>
              <input type="radio" name="density" id={id} value={id}
                data-sky-value={index} defaultChecked={index === 0} />
              <label htmlFor={id}>{copy[`projects-${id}`]}
                <span>{sun + peak + wave} {copy["projects-etch-words"]}</span>
              </label>
            </Fragment>
          ))}
        </fieldset>
        <div className={styles.zoom}>
          <input id="etch-lake" type="checkbox" />
          <label htmlFor="etch-lake">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20"
              fill="none" stroke="currentColor" strokeWidth="1.7">
              <circle cx="8" cy="8" r="6.5" />
              <path d="M13 13L19 19M4.5 8h7" />
              <path d="M8 4.5v7" />
            </svg>
            {copy["projects-etch-zoom"]}
          </label>
        </div>
        <div className={styles.proofs} aria-live="polite">
          {prints.map(print => (
            <figure key={print.id} data-print={print.id}>
              <div className={styles.paper}>
                <div className={styles.crop}>
                  {/* Fixed original raster and path-only derivative. No source XML in the browser. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img width="400" height="360" loading="lazy" alt={copy["projects-sunrise-alt"]}
                    src={`/assets/play/projects/${print.id}.png`} className={styles.original} />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img width="1200" height="1080" loading="lazy" alt={copy["projects-etch-contour-alt"]}
                    src={`/assets/play/projects/etch/${print.id}.webp`} className={styles.contour} />
                </div>
                <figcaption>
                  {regions.map(key => (
                    <span key={key}>{copy[`projects-etch-${key}`]} × {print[key]}</span>
                  ))}
                </figcaption>
              </div>
            </figure>
          ))}
        </div>
      </div>
      <p className={styles.note}>{copy["projects-etch-contour-note"]}</p>
    </div>
  );
}
