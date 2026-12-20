import { Fragment } from "react";
import comparison from "@/content/presentation/play-cedar-screen.v1.json";
import samples from "@/content/presentation/play-projects.v1.json";
import { SITE_COPY } from "@/lib/copy";
import { Bottle } from "./FlowBlock";
import { Highway, Neighborhood } from "./FieldScenes";
import shot from "./Orbit.module.css";
import styles from "./Fieldwork.module.css";

const { cedar, road, hold } = samples;
const copy = SITE_COPY.play;
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const short = new Intl.NumberFormat("en-US", { notation: "compact", style: "currency", currency: "USD" });
const change = (value: number) => (value > 0 ? "+" : "") + value.toFixed(2);
const storms = [copy["projects-storm-1"], copy["projects-storm-2"], copy["projects-storm-3"], copy["projects-storm-4"]];
const { screens, designCount } = comparison;
const { minimumReductionPercent, maximumPeakIncreaseCfs } = cedar.limits;
const opening = screens[1];

// The alternatives are sorted by cost, but retain their original signal IDs.
// Budget decisions always use the unrounded, offline screen.
const examples = comparison.illustrations.map(({ id, peakChanges }, index) => {
  const plan = comparison.designs.find(row => row.id === id);
  if (!plan) throw new Error("Missing Cedar Trace screen");
  return { ...plan, index, peakChanges, peak: Math.max(...peakChanges) };
}).sort((a, b) => a.costUSD - b.costUSD);
const contenders = comparison.designs.filter(design =>
  screens.some(screen => screen.qualifying.includes(design.id)),
).sort((a, b) => a.costUSD - b.costUSD);

function DrainagePlans() {
  return (
    <fieldset className={styles.picker}>
      <legend>{copy["projects-cedar-select"]}</legend>
      <div className={styles.plans}>
        {examples.map(({ id, index, costUSD, reduction, peak }) => (
          <Fragment key={id}>
            <input type="radio" name="cedar" id={`cedar-${index}`} value={index} data-sky-value={index}
              defaultChecked={opening.qualifying.includes(id)} aria-describedby={`cedar-${index}-result`} />
            <label htmlFor={`cedar-${index}`}>{id}</label>
            <div className={styles.panel} id={`cedar-${index}-result`}>
              <dl className={styles.stats}>
                <div><dt>{copy["projects-cost"]}</dt><dd>{dollars.format(costUSD)}</dd></div>
                <div><dt>{copy["projects-cut"]} ≥ {minimumReductionPercent}%</dt><dd>{reduction.toFixed(3)}%</dd></div>
                <div><dt>{copy["projects-peak"]} ≤ {maximumPeakIncreaseCfs}</dt><dd>{change(peak)} <small>ft³/s</small></dd></div>
              </dl>
              {screens.map(({ budgetUSD, qualifying }, i) => (
                <strong key={budgetUSD} className={styles.verdict} data-budget={i}
                  data-missed={!qualifying.includes(id)}>
                  {qualifying.includes(id) ? copy["projects-pass"] : [
                    costUSD > budgetUSD && copy["projects-cedar-over"],
                    reduction < minimumReductionPercent && copy["projects-cedar-short"],
                    peak > maximumPeakIncreaseCfs && copy["projects-cedar-rise"],
                  ].filter(Boolean).join(" · ")}
                </strong>
              ))}
            </div>
          </Fragment>
        ))}
      </div>
    </fieldset>
  );
}

function StormResults() {
  return (
    <details className={styles.evidence}>
      <summary>{copy["projects-cedar-compare"]}</summary>
      <p>{copy["projects-cedar-rules"]}</p>
      <div className={styles.tables}>
        <div>
          <table aria-label={copy["projects-peaks"]}>
            <caption>{copy["projects-peaks"]} · ft³/s</caption>
            <thead><tr><th scope="col">{copy["projects-design"]}</th>
              {storms.map(storm => <th key={storm} scope="col">{storm}</th>)}
            </tr></thead>
            <tbody>{examples.map(({ id, peakChanges }) => (
              <tr key={id}><th scope="row">{id}</th>
                {peakChanges.map((value, i) =>
                  <td key={storms[i]} data-missed={value > maximumPeakIncreaseCfs}>{change(value)}</td>)}
              </tr>
            ))}</tbody>
          </table>
          <p>{copy["projects-unit"]}</p>
          <p>{cedar.designs[0].id} · {storms[2]} · {cedar.longStorm.baselineCfs} → {cedar.longStorm.peakCfs} ft³/s</p>
        </div>
        <div className={styles.contenders} role="region" aria-label={copy["projects-cedar-table"]} tabIndex={0}>
          <table>
            <caption>{copy["projects-cedar-table"]}</caption>
            <thead><tr>
              <th scope="col">{copy["projects-design"]}</th>
              <th scope="col">{copy["projects-cost"]}</th>
              <th scope="col">{copy["projects-cut"]} ≥ {minimumReductionPercent}%</th>
            </tr></thead>
            <tbody>{contenders.map(row => (
              <tr key={row.id}>
                <th scope="row">{row.id}<small>{row.retained ? copy["projects-cedar-files"] : copy["projects-cedar-metrics"]}</small></th>
                <td>{dollars.format(row.costUSD)}
                  {screens.map(({budgetUSD,qualifying}, index) => (
                    <small key={budgetUSD} data-budget={index} data-missed={!qualifying.includes(row.id)}>
                      {qualifying.includes(row.id) ? copy["projects-pass"] : copy["projects-cedar-over"]}
                    </small>
                  ))}
                </td>
                <td>{row.reduction.toFixed(3)}%</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
      <p>{copy["projects-cedar-warning"]}</p>
    </details>
  );
}

export function CedarTrace({ standalone = false }: { standalone?: boolean } = {}) {
  const Heading = standalone ? "h1" : "h2";
  return (
    <div className={styles.cedar}>
      <div className={styles.spread}>
        <header>
          <span>{copy["projects-gi"]} · {copy["projects-cedar-synthetic"]}</span>
          <Heading id="rooftop-title">{copy["projects-cedar"]}</Heading>
          <p>{copy["projects-cedar-intro"]}</p>
        </header>
        <Neighborhood />
        <div className={styles.console}>
          <fieldset className={styles.picker}>
            <legend>{copy["projects-cedar-budget"]} · {comparison.horizonYears} {copy["projects-cedar-years"]}</legend>
            <div className={styles.budgets}>
              {screens.map(({budgetUSD}, index) => (
                <Fragment key={budgetUSD}>
                  <input type="radio" name="cedar-budget" value={index} id={`cedar-budget-${budgetUSD}`}
                    defaultChecked={opening.budgetUSD === budgetUSD} aria-describedby={`cedar-budget-${budgetUSD}-result`} />
                  <label htmlFor={`cedar-budget-${budgetUSD}`} title={dollars.format(budgetUSD)}>{short.format(budgetUSD)}</label>
                </Fragment>
              ))}
            </div>
          </fieldset>
          <DrainagePlans />
        </div>
      </div>
      <section className={styles.counts}>
        <div><h3>{copy["projects-cedar-count"]}</h3><p>{copy["projects-cedar-result"]}</p></div>
        {screens.map(({budgetUSD, qualifying, benchmarkPassing}, index) => (
          <dl key={budgetUSD} className={styles.stats} id={`cedar-budget-${budgetUSD}-result`} data-budget={index}>
            <div><dt>{copy["projects-cedar-all"]}</dt><dd>{qualifying.length} / {designCount}</dd></div>
            <div><dt>{copy["projects-cedar-retained"]}</dt>
              <dd>{examples.filter(plan => plan.retained && qualifying.includes(plan.id)).length} / {cedar.designs.length}</dd>
            </div>
            <div><dt>{copy["projects-cedar-benchmark"]}</dt><dd>{benchmarkPassing} / {comparison.benchmark.designCount}</dd></div>
          </dl>
        ))}
      </section>
      <StormResults />
    </div>
  );
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const labels = [copy["projects-case-low"], copy["projects-case-mid"], copy["projects-case-high"], copy["projects-case-future"]];
const scenarios = road.cases.map(({ id, baseline, candidate }, index) => ({
  id, label: labels[index], baseline: sum(baseline), candidate: sum(candidate),
  difference: 100 * (sum(candidate) / sum(baseline) - 1),
}));

export function Ridgeway({ standalone = false }: { standalone?: boolean } = {}) {
  const Heading = standalone ? "h1" : "h2";
  return (
    <div className={styles.road}>
      <div className={styles.spread}>
        <header>
          <span>{copy["projects-eco"]} · {copy["projects-road-context"]}</span>
          <Heading id="rooftop-title">{copy["projects-road"]}</Heading>
          <p>{copy["projects-road-intro"]}</p>
        </header>
        <Highway />
        <div className={styles.console}>
          <fieldset className={styles.picker}>
            <legend>{copy["projects-road-display"]}</legend>
            <div className={styles.layers}>
              <input type="radio" id="road-before" name="road-view" value="0" />
              <label htmlFor="road-before">{copy["projects-baseline"]}</label>
              <input type="radio" id="road-after" name="road-view" value="1" defaultChecked />
              <label htmlFor="road-after">{copy["projects-candidate"]}</label>
            </div>
          </fieldset>
          <fieldset className={styles.picker}>
            <legend>{copy["projects-road-select"]}</legend>
            <div className={styles.scenarios}>
              {scenarios.map(({id, label, baseline, candidate, difference}, index) => (
                <Fragment key={id}>
                  <input type="radio" name="road" id={`road-${index}`} value={index} data-sky-value={index}
                    defaultChecked={index === 0} aria-describedby={`road-${index}-result`} />
                  <label htmlFor={`road-${index}`}>{label}</label>
                  <div className={styles.panel} id={`road-${index}-result`}>
                    <span>{copy["projects-road-current"]}</span>
                    <p className={styles.reading}>
                      <strong data-layer="0">{baseline.toFixed(3)}</strong>
                      <strong data-layer="1">{candidate.toFixed(3)}</strong>
                      <span data-layer="0"><small>{copy["projects-road-figure-before"]}</small></span>
                      <span data-layer="1">{change(difference)}%<small>{copy["projects-threshold"]} {road.threshold}%</small></span>
                    </p>
                  </div>
                </Fragment>
              ))}
            </div>
          </fieldset>
        </div>
      </div>
      <div className={styles.observation}>
        <h3>{copy["projects-road-check"]}</h3>
        <p>{copy["projects-road-result"]}</p>
      </div>
      <details className={styles.evidence}>
        <summary>{copy["projects-road-all"]}</summary>
        <p>{copy["projects-road-review"]}</p>
        <table aria-label={copy["projects-road-all"]}>
          <thead><tr><th scope="col">{copy["projects-scenario"]}</th>
            <th scope="col">{copy["projects-baseline"]}</th>
            <th scope="col">{copy["projects-candidate"]}</th>
            <th scope="col">{copy["projects-change"]}</th>
          </tr></thead>
          <tbody>{scenarios.map(({id, label, baseline, candidate, difference}) => (
            <tr key={id}>
              <th scope="row">{label}</th>
              <td>{baseline.toFixed(3)}</td>
              <td>{candidate.toFixed(3)}</td>
              <td>{change(difference)}%</td>
            </tr>
          ))}</tbody>
        </table>
        <p>{copy["projects-road-measure"]}</p>
      </details>
    </div>
  );
}

export function HeroHold() {
  const { width, height, frames } = hold.storyboard;
  const moments = ["start", "middle", "end"] as const;
  return (
    <>
      <p className={shot.brief}>{copy["projects-hold-intro"]}</p>
      <div className={shot.cut}>
        <div>
          <fieldset className={shot.marks} aria-label={copy["projects-hold-frame"]}
            aria-description={copy["projects-hold-strip"]}>
            {frames.map((box, index) => (
              <Fragment key={box.frame}>
                <input type="radio" name="hold-frame" id={`hold-${box.frame}`} defaultChecked={box === frames[0]} />
                <label htmlFor={`hold-${box.frame}`}>{copy[`projects-hold-${moments[index]}`]}</label>
                <figure className={shot.still}>
                  <svg aria-hidden="true" viewBox={`0 0 ${width} ${height}`}>
                    <defs>
                      <linearGradient id={`light-${box.frame}`} x2=".9" y2=".4">
                        <stop stopColor="#153b42" /><stop offset=".5" stopColor="#729687" />
                        <stop offset="1" stopColor="#e8dcb1" />
                      </linearGradient>
                    </defs>
                    <rect width={width} height={height} fill={`url(#light-${box.frame})`} />
                    <g transform="skewX(-31)" fill="#fff6cb" opacity=".38">
                      <rect x="153" width="52" height={height} />
                      <rect x="215" width="52" height={height} />
                      <rect x="277" width="52" height={height} />
                    </g>
                    <rect y="127" width={width} height="53" fill="#ccb392" />
                    <path d="M280 127H320V180H80Z" fill="#f9dab0" />
                    <Bottle x={box.x + box.width / 2} y={box.y + box.height / 2}
                      width={box.width} height={box.height} angle={0} />
                    <path d="M10 24V10H24M296 10H310V24M310 156V170H296M24 170H10V156" stroke="#fff3d6" fill="none" />
                    <path d="M160 15V165" stroke="#fff3d6" strokeDasharray="2 3" opacity=".68" />
                  </svg>
                </figure>
              </Fragment>
            ))}
          </fieldset>
          <p className={shot.caption}>{copy["projects-hold-caption"]}</p>
        </div>
        <fieldset className={shot.timing} aria-label={copy["projects-plan"]}>
          {[hold.before, hold.after].map((pass, index) => (
            <Fragment key={pass.durationSeconds}>
              <input type="radio" name="plan" id={`plan-${index}`} data-sky-value={index}
                aria-describedby={`plan-result-${index}`} defaultChecked={index === 0} />
              <label htmlFor={`plan-${index}`}>
                {index === 0 ? copy["projects-before"] : copy["projects-after"]}
              </label>
              <div className={shot.timeline}>
                {[pass.durationSeconds, hold.after.durationSeconds].map((duration, row) => (
                  <div key={row}>
                    <span>{row === 0 ? copy["projects-plan"] : copy["projects-take"]}</span>
                    <b>{duration} s</b>
                    <svg viewBox="0 0 400 26" aria-hidden="true">
                      {Array.from({ length: hold.before.durationSeconds }, (_, i) => (
                        <rect key={i} x={i * 50 + 1} y="1" rx="2" width="45" height="24"
                          fill={i < duration ? "currentColor" : "none"} stroke="currentColor"
                          className={i >= hold.after.durationSeconds && i < pass.durationSeconds ? shot.gap : undefined}
                          strokeDasharray={i < duration ? undefined : "5 3"}
                          opacity={i < duration ? 1 : .65} />
                      ))}
                    </svg>
                  </div>
                ))}
                <p id={`plan-result-${index}`} data-mismatch={pass.findingKinds.includes("duration")}>
                  {pass.findingKinds.includes("duration") ? copy["projects-flag"] : copy["projects-clear"]}
                </p>
                <span>{copy[index === 0 ? "projects-hold-problem" : "projects-hold-solution"]}</span>
              </div>
            </Fragment>
          ))}
        </fieldset>
      </div>
    </>
  );
}
