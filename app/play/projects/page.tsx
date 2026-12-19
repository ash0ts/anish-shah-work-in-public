import Link from "next/link";
import type { Metadata } from "next";
import { Fragment } from "react";
import samples from "@/content/presentation/play-projects.v1.json";
import { SITE_COPY } from "@/lib/copy";
import { publicPageMetadata } from "@/lib/seo";
import styles from "./Projects.module.css";

const { cedar, road, hold } = samples;
const copy = SITE_COPY.play;
const projects = [
  { ...cedar, name: copy["projects-cedar"], tool: copy["projects-gi"], intro: copy["projects-cedar-intro"], result: copy["projects-cedar-result"], link: copy["projects-gi-source"], Example: CedarTrace },
  { ...road, name: copy["projects-road"], tool: copy["projects-eco"], intro: copy["projects-road-intro"], result: copy["projects-road-result"], link: copy["projects-eco-source"], Example: Ridgeway },
  { ...hold, name: copy["projects-hold"], tool: copy["projects-flow"], intro: copy["projects-hold-intro"], result: copy["projects-hold-result"], link: copy["projects-flow-source"], Example: HeroHold },
];

export const metadata: Metadata = publicPageMetadata({
  title: copy["projects-title"],
  description: copy["projects-description"],
  path: "/play/projects",
});

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const change = (value: number) => (value > 0 ? "+" : "") + value.toFixed(2);
const storms = [copy["projects-storm-1"], copy["projects-storm-2"], copy["projects-storm-3"], copy["projects-storm-4"]];

function CedarTrace() {
  return (
    <>
      <p>{copy["projects-cedar-rules"]}</p>
      <table>
        <thead><tr>
          <th scope="col">{copy["projects-design"]}</th>
          <th scope="col">{copy["projects-cost"]}<small>≤ {dollars.format(cedar.limits.maximumCostThousandUSD * 1000)}</small></th>
          <th scope="col">{copy["projects-cut"]}<small>≥ {cedar.limits.minimumReductionPercent}%</small></th>
          <th scope="col">{copy["projects-peak"]}<small>≤ {cedar.limits.maximumPeakIncreaseCfs} ft³/s</small></th>
        </tr></thead>
        <tbody>{cedar.designs.map((plan) => (
          <tr key={plan.id} className={plan.eligible ? styles.passes : undefined}>
            <th scope="row">{plan.id}{plan.eligible && <small>{copy["projects-pass"]}</small>}</th>
            <td>{dollars.format(plan.costUSD)}</td>
            <td>{plan.reduction.toFixed(2)}%</td>
            <td>{change(Math.max(...plan.peakChanges))}</td>
          </tr>
        ))}</tbody>
      </table>
      <details>
        <summary>{copy["projects-peaks"]}</summary>
        <p>{copy["projects-unit"]}</p>
        <p className={styles.threshold}>{cedar.designs[0].id} · {storms[2]} · {cedar.longStorm.baselineCfs} → {cedar.longStorm.peakCfs} ft³/s</p>
        <table>
          <thead><tr><th scope="col">{copy["projects-design"]}</th>
            {storms.map((storm) => <th key={storm} scope="col">{storm}</th>)}
          </tr></thead>
          <tbody>{cedar.designs.map(({ id, peakChanges }) => (
            <tr key={id}><th scope="row">{id}</th>
              {peakChanges.map((value, i) => <td key={storms[i]}>{change(value)}</td>)}
            </tr>
          ))}</tbody>
        </table>
      </details>
    </>
  );
}

const maximum = Math.max(...road.cases.flatMap(({ baseline, candidate }) => [...baseline, ...candidate]));
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

// Rotate the 4 by 12 road mask so the long axis runs across the table.
function Strip({ values }: { values: number[] }) {
  return (
    <svg viewBox="0 0 120 40" aria-hidden="true" className={styles.strip}>
      {values.map((value, index) => (
        <rect key={index} x={Math.floor(index / 4) * 10} y={(3 - index % 4) * 10}
          width="9" height="9" fill="currentColor" fillOpacity={Math.sqrt(value / maximum)} />
      ))}
    </svg>
  );
}

function Ridgeway() {
  const labels = [copy["projects-case-low"], copy["projects-case-mid"], copy["projects-case-high"], copy["projects-case-future"]];
  return (
    <>
      <p>{copy["projects-map-key"]}</p>
      <table>
        <thead><tr><th scope="col">{copy["projects-scenario"]}</th>
          <th scope="col">{copy["projects-baseline"]}</th>
          <th scope="col">{copy["projects-candidate"]}</th>
          <th scope="col">{copy["projects-change"]}</th>
        </tr></thead>
        <tbody>{road.cases.map(({ id, baseline, candidate }, index) => (
          <tr key={id}>
            <th scope="row">{labels[index]}</th>
            <td><Strip values={baseline} />{sum(baseline).toFixed(3)}</td>
            <td><Strip values={candidate} />{sum(candidate).toFixed(3)}</td>
            <td>{change(100 * (sum(candidate) / sum(baseline) - 1))}%</td>
          </tr>
        ))}</tbody>
      </table>
      <p className={styles.threshold}>{copy["projects-threshold"]} &gt; {road.threshold}%</p>
    </>
  );
}

function HeroHold() {
  const { width, height, frames } = hold.storyboard;
  return (
    <>
      <figure className={styles.contactSheet}>
        {frames.map((box) => (
          <div key={box.frame}>
            <svg aria-hidden="true" viewBox={`0 0 ${width} ${height}`}>
              <rect width={width} height={height} fill="#ded9cd" />
              <rect y="145" width={width} height="35" fill="#c4b8a3" />
              <g transform={`translate(${box.x} ${box.y})`}>
                <ellipse cx="21" cy="101" rx="33" ry="7.5" fill="#b7aa96" />
                <rect y="13" width={box.width} height={box.height - 13} rx="9" fill="#244a40" />
                <rect x="9" width="23" height="17" fill="#1c2420" />
                <rect x="3" y="36" width="35" height="41" fill="#f6f2dd" />
              </g>
            </svg>
            {copy["projects-hold-frame"]} {box.frame}
          </div>
        ))}
        <figcaption>{copy["projects-hold-strip"]}</figcaption>
      </figure>
      <fieldset className={styles.timing}>
      <legend>{copy["projects-plan"]}</legend>
      {([hold.before, hold.after]).map((pass, index) => (
        <Fragment key={pass.durationSeconds}>
          <input type="radio" name="plan" id={`plan-${index}`} defaultChecked={index === 0} />
          <label htmlFor={`plan-${index}`}>
            {index === 0 ? copy["projects-before"] : copy["projects-after"]} · {pass.durationSeconds} s
          </label>
          <div className={styles.timeline}>
            {([pass.durationSeconds, hold.after.durationSeconds]).map((duration, row) => (
              <div key={row}>
                <span>{row === 0 ? copy["projects-plan"] : copy["projects-take"]}</span>
                <b>{duration} s</b>
                <svg viewBox="0 0 400 26" aria-hidden="true">
                  {Array.from({ length: hold.before.durationSeconds }, (_, i) => (
                    <rect key={i} x={i * 50 + 1} y="1" width="46" height="24" stroke="currentColor"
                      fill={i < duration ? "currentColor" : "none"} />
                  ))}
                </svg>
              </div>
            ))}
            <p>{pass.findingKinds.includes("duration") ? copy["projects-flag"] : copy["projects-clear"]}
              <small>{pass.measuredFrames} {copy["projects-frames"]}</small></p>
          </div>
        </Fragment>
      ))}
      </fieldset>
    </>
  );
}

export default function ProjectsPage() {
  return (
    <main id="main" className={`site-main ${styles.page}`}>
      <header className={styles.header}>
        <Link href="/play" prefetch={false}>← {copy["projects-back"]}</Link>
        <h1>{copy["projects-title"]}</h1>
        <p>{copy["projects-intro"]}</p>
        <nav aria-label={copy["projects-title"]}>
          {projects.map(({ id, name }, index) => (
            <a href={`#${id}`} key={id}><span>0{index + 1}</span> {name} ↓</a>
          ))}
        </nav>
      </header>
      {projects.map(({ id, tool, name, intro, result, href, link, Example }, index) => (
        <section id={id} key={id} aria-labelledby={`${id}-title`} className={styles.project}>
          <div>
            <div className={styles.label}>0{index + 1} / {tool}</div>
            <h2 id={`${id}-title`}>{name}</h2>
            <p>{intro}</p>
          </div>
          <div className={styles.example}><Example /></div>
          <div className={styles.result}>
            <p>{result}</p>
            <a href={href}>{link} ↗</a>
          </div>
        </section>
      ))}
    </main>
  );
}
