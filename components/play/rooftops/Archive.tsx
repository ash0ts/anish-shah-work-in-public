import { Fragment, useId } from "react";
import { SITE_COPY } from "@/lib/copy";
import { studyHref } from "@/lib/play-side-projects";
import stats from "@/content/presentation/play-psp-examples.v1.json";
import styles from "./Archive.module.css";

const copy = SITE_COPY.play;
const sections = ["library", "world", "memory"] as const;
const format = new Intl.NumberFormat("en-US");

// Front view of Ilya Ostrovsky's Sony PSP. The screen is a transparent
// opening in the render. All controls and text stay native, including in the room.
function Icon({ index }: { index: number }) {
  return (
    <svg aria-hidden="true" width="44" height="32" viewBox="0 0 48 36" fill="currentColor">
      {index === 0 ? (
        <g>
          <path d="M13 6Q6 6 2 26Q1 39 17 26H31Q47 39 46 26Q42 6 35 6L29 8H19Z" />
          <path stroke="#22549c" strokeWidth="3" d="M13 12v11M8 17.5H18" />
          <circle cx="30" cy="15" r="2.3" fill="#22549c" /><circle cx="38" cy="19" r="2.3" fill="#22549c" />
        </g>
      ) : index === 1 ? (
        <g fill="none" stroke="currentColor" strokeWidth="2.6">
          <circle cx="24" cy="18" r="15" /><ellipse cx="24" cy="18" rx="7.4" ry="15" />
          <path d="M9 18H39M12 9Q24 15 36 9M12 27Q24 21 36 27" />
        </g>
      ) : (
        <path fillRule="evenodd" d="M13 2H31L36 7V34H12V3Z M16 5v8h3V5ZM21 5v8h3V5ZM26 5v8h3V5ZM16 19V29H32V19Z" />
      )}
    </svg>
  );
}

function Reading({ index }: { index: number }) {
  const readings = [
    [
      [copy["projects-psp-unique"], format.format(stats.titles)],
      [copy["projects-psp-count"], format.format(stats.listings)],
    ],
    stats.topRegions.map(({ name, count }) => [name, format.format(count)]),
    [
      [copy["projects-psp-combined"], (stats.totalMiB / 1024 ** 2).toFixed(2) + " TiB"],
      [copy["projects-psp-typical"], stats.medianMiB + " MiB"],
    ],
  ];
  return (
    <dl className={styles.reading}>
      {readings[index].map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
      ))}
    </dl>
  );
}

export function Archive({ standalone = false }: { standalone?: boolean } = {}) {
  const Heading = standalone ? "h1" : "h2";
  const prefix = useId();
  return (
    <div className={styles.memorial}>
      <header className={styles.heading}>
        <Heading id="rooftop-title">{copy["projects-myrient"]}</Heading>
        <p>{copy["projects-psp-story"]}</p>
      </header>
      <fieldset className={styles.menu}>
        <legend>{copy["projects-psp-compare"]}</legend>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={styles.shell} width="1800" height="818" alt="" src="/assets/play/projects/psp.webp" loading="lazy" />
        {sections.map((key, index) => {
          const id = prefix + index;
          return (
            <Fragment key={key}>
              <input type="radio" name="psp-example" id={id} data-sky-value={index} defaultChecked={index === 0}
                aria-labelledby={id + "-tab"} aria-describedby={id + "-reading"} />
              <label htmlFor={id} id={id + "-tab"} className={styles.icon} data-tab={key}>
                <Icon index={index} />
                <span>{copy[`projects-psp-${key}`]}</span>
              </label>
              <div className={styles.panel} data-tab={key}>
                <div className={styles.screen} aria-hidden="true">
                  <svg className={styles.wave} viewBox="0 0 400 225" preserveAspectRatio="none">
                    <path d="M0 75C154 74 256 172 400 80V94C238 179 116 64 0 110Z" fill="#a8edff" opacity=".36" />
                    <path d="M0 188C163 146 271 240 400 140V164C252 214 153 131 0 192Z" fill="#ceffff" opacity=".28" />
                    {Array.from({length: 11}, (_, i) => (
                      <path key={i} d={`M0 ${124 + i * 2} C180 ${170 + i * 6} 202 ${90 - i * 3} 400 ${166 - i * 5}`}
                        stroke="white" opacity=".17" strokeWidth=".72" fill="none" />
                    ))}
                  </svg>
                  <span className={styles.date}>{copy["projects-psp-snapshot"]}</span>
                </div>
                <label htmlFor={prefix + (index + 2) % 3} className={styles.back} aria-hidden="true" title={copy["projects-psp-prev"]} />
                <label htmlFor={prefix + (index + 1) % 3} className={styles.forward} aria-hidden="true" title={copy["projects-psp-next"]} />
                <div className={styles.info} id={id + "-reading"}>
                  <Reading index={index} />
                  <p>{index === 0 ? <>{format.format(stats.multiTitleCount)} {copy["projects-psp-detail-library"]} {stats.mostListed.title} {copy["projects-psp-leads"]} {stats.mostListed.count} {copy["projects-psp-count"]}.</> :
                    index === 1 ? <>{stats.regions} {copy["projects-psp-tags"]} · {copy["projects-psp-detail-regions"]}</> :
                    copy["projects-psp-detail-storage"]}</p>
                </div>
              </div>
            </Fragment>
          );
        })}
      </fieldset>
      <div className={styles.footer}>
        <a href={standalone ? "#psp-directory" : studyHref("psp-listings") + "#psp-directory"} data-project-page={standalone ? undefined : true}>
          {copy["projects-psp-browse"]} <span aria-hidden="true">↓</span>
        </a>
        <details>
          <summary>{copy["projects-psp-credit"]}</summary>
          <p><a href="https://sketchfab.com/3d-models/sony-psp-dca89d10ec304d0cab76837750df7761">{copy["projects-psp-artist"]}</a>
            {" · "}<a href="https://creativecommons.org/licenses/by/4.0/">{copy["projects-psp-license"]}</a></p>
          <p>{copy["projects-psp-render"]}</p>
        </details>
      </div>
    </div>
  );
}
