import { Fragment, useId } from "react";
import { SITE_COPY } from "@/lib/copy";
import editions from "@/content/presentation/play-psp-examples.v1.json";
import archive from "./Archive.module.css";

const copy = SITE_COPY.play;
const notes = [copy["projects-psp-regions"], copy["projects-psp-dates"], copy["projects-psp-same"]];

function Ribbon() {
  return (
    <svg aria-hidden="true" className={archive.wave} viewBox="0 0 400 180" preserveAspectRatio="none">
      <path d="M0 94C118 22 152 222 400 34V96C233 5 160 198 0 116Z" fill="#88dcff" opacity=".14" />
      <g stroke="#cdf6ff" fill="none" strokeWidth=".7" opacity=".38">
        {Array.from({ length: 16 }, (_, i) => (
          <path key={i} d={`M0 ${94 + 1.5 * i} C${118 + 3 * i} ${22 + 12 * i} ${152 + 5 * i} ${222 - 14 * i} 400 ${34 + 4 * i}`} />
        ))}
      </g>
    </svg>
  );
}

// The hardware controls and visible title labels share native radios. They
// trigger the existing light signal in the room and work without scripting.
export function Archive() {
  const prefix = useId();
  return (
    <fieldset className={archive.compare}>
      <legend>{copy["projects-psp-compare"]}</legend>
      {editions.map((records, index) => {
        const id = `${prefix}-${index}`;
        const previous = (index + editions.length - 1) % editions.length;
        const next = (index + 1) % editions.length;
        const title = records[0].title;
        return (
          <Fragment key={title}>
            <input type="radio" name="psp-example" id={id} data-sky-value={index} data-sky-count={records.length}
              defaultChecked={index === 0} aria-label={title} aria-describedby={id + "-note"} />
            <label htmlFor={id}>{title.split(" ")[0]}</label>
            <div className={archive.panel}>
              <div className={archive.handheld}>
                <label htmlFor={`${prefix}-${previous}`} aria-hidden="true" className={archive.pad} title={copy["projects-psp-prev"]}>
                  <span />
                </label>
                <div className={archive.screen}>
                  <Ribbon />
                  <div className={archive.status}>
                    <span>{records.length} {copy["projects-psp-count"]}</span>
                    <span aria-hidden="true">{index + 1} / {editions.length}</span>
                  </div>
                  <div className={archive.title}>
                    <span aria-hidden="true" className={archive.disc} />
                    <strong>{title}</strong>
                  </div>
                </div>
                <label htmlFor={`${prefix}-${next}`} aria-hidden="true" className={archive.keys} title={copy["projects-psp-next"]}>
                  <span><i /><i /><i /><i /></span>
                </label>
              </div>
              <div className={archive.editions}>
                {records.map(row => {
                  const disc = row.filename.match(/\(Disc (\d+)\)/u)?.[1];
                  return (
                    <details key={row.filename}>
                      <summary>
                        <span>{row.region.join(", ")}{disc && ` · ${copy["projects-psp-disc"]} ${disc}`}</span>
                        <span>{row.displayedSize}</span>
                      </summary>
                      <p>{row.filename}</p>
                      <p>{row.listedAt}</p>
                    </details>
                  );
                })}
              </div>
              <p id={id + "-note"}>{notes[index]}</p>
            </div>
          </Fragment>
        );
      })}
    </fieldset>
  );
}
