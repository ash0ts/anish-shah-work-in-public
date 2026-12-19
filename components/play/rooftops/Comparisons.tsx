import { Fragment, type ReactNode } from "react";
import comparison from "@/content/presentation/play-cedar-screen.v1.json";
import samples from "@/content/presentation/play-projects.v1.json";
import { SITE_COPY } from "@/lib/copy";
import controls from "./Fieldwork.module.css";
import styles from "./Projects.module.css";

const { cedar, road, hold } = samples;
const copy = SITE_COPY.play;
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const change = (value: number) => (value > 0 ? "+" : "") + value.toFixed(2);
const storms = [copy["projects-storm-1"], copy["projects-storm-2"], copy["projects-storm-3"], copy["projects-storm-4"]];
// Match by ID so the teaching order stays independent of the cost ranking.
// All verdicts come from the unrounded screen. Round only for display.
const { screens, designCount } = comparison;
const contenders = comparison.designs.filter(design =>
  screens.some(screen => screen.qualifying.includes(design.id)),
).sort((a, b) => a.costUSD - b.costUSD);
const examples = cedar.designs.map(plan => {
  const result = comparison.designs.find(row => row.id === plan.id && row.retained);
  if (!result) throw new Error("Missing Cedar Trace screen");
  return { ...plan, costUSD: result.costUSD, reduction: result.reduction };
});
const { minimumReductionPercent, maximumPeakIncreaseCfs } = cedar.limits;

// Each radio and result are adjacent so the selection works before hydration
// and in the server-rendered directory with scripts disabled.
function Choice({ group, index, label, children }: {
  group: "cedar" | "road"; index: number; label: string; children: ReactNode;
}) {
  const id = `${group}-${index}`;
  return (
    <>
      <input type="radio" name={group} id={id} value={index} data-sky-value={index}
        defaultChecked={index === 0} aria-describedby={`${id}-result`} />
      <label htmlFor={id}>{label}</label>
      <div className={controls.panel} id={`${id}-result`}>{children}</div>
    </>
  );
}

// Budget switches never send an alternative number to the four-design skyline.
function BudgetPicker() {
  return (
    <fieldset className={controls.picker}>
      <legend>{copy["projects-cedar-budget"]}</legend>
      <div className={`${controls.options} ${controls.budgets}`}>
        {screens.map(({ budgetUSD, qualifying, benchmarkPassing }) => {
          const id = `cedar-budget-${budgetUSD}`;
          // Keep the two cheapest designs visible even when neither qualifies.
          const visible = contenders.filter((row, i) => i < 2 || qualifying.includes(row.id));
          const retained = examples.filter(plan => qualifying.includes(plan.id)).length;
          return (
            <Fragment key={id}>
              <input type="radio" name="cedar-budget" id={id} value={budgetUSD}
                defaultChecked={budgetUSD === 185000} aria-describedby={`${id}-result`} />
              <label htmlFor={id}>{dollars.format(budgetUSD)}</label>
              <div className={controls.panel} id={`${id}-result`}>
                <dl className={controls.totals}>
                  <div>
                    <dt>{copy["projects-cedar-all"]}</dt>
                    <dd>{qualifying.length} / {designCount}</dd>
                  </div>
                  <div>
                    <dt>{copy["projects-cedar-retained"]}</dt>
                    <dd data-none={!retained}>{retained} / {examples.length}</dd>
                  </div>
                  <div>
                    <dt>{copy["projects-cedar-benchmark"]}</dt>
                    <dd>{benchmarkPassing} / {comparison.benchmark.designCount}</dd>
                  </div>
                </dl>
                <div className={controls.contenders} role="region" aria-label={copy["projects-cedar-table"]}
                  tabIndex={visible.length > 2 ? 0 : undefined}>
                  <table aria-label={copy["projects-cedar-table"]}>
                    <thead><tr>
                      <th scope="col">{copy["projects-design"]}</th>
                      <th scope="col">{copy["projects-cost"]}</th>
                      <th scope="col">{copy["projects-cut"]} ≥ {minimumReductionPercent}%</th>
                    </tr></thead>
                    <tbody>{visible.map(row => (
                      <tr key={row.id} className={qualifying.includes(row.id) ? styles.passes : undefined}>
                        <th scope="row">{row.id}
                          <small>{row.retained ? copy["projects-cedar-files"] : copy["projects-cedar-metrics"]}</small>
                        </th>
                        <td>{dollars.format(row.costUSD)}
                          <small>{qualifying.includes(row.id) ? copy["projects-pass"] : copy["projects-cedar-over"]}</small>
                        </td>
                        <td>{row.reduction.toFixed(3)}%</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              </div>
            </Fragment>
          );
        })}
      </div>
    </fieldset>
  );
}

function StormResult({ plan }: { plan: typeof examples[number] }) {
  const peak = Math.max(...plan.peakChanges);
  return (
    <>
      <dl className={controls.limits}>
        {screens.map(({ budgetUSD }, index) => (
          <div key={budgetUSD} data-budget={index} data-missed={plan.costUSD > budgetUSD}>
            <dt>{copy["projects-cost"]}</dt>
            <dd>{dollars.format(plan.costUSD)}<small>≤ {dollars.format(budgetUSD)}</small></dd>
          </div>
        ))}
        <div data-missed={plan.reduction < minimumReductionPercent}>
          <dt>{copy["projects-cut"]}</dt>
          <dd>{plan.reduction.toFixed(3)}%<small>≥ {minimumReductionPercent}%</small></dd>
        </div>
        <div data-missed={peak > maximumPeakIncreaseCfs}>
          <dt>{copy["projects-peak"]}</dt>
          <dd>{change(peak)}<small>≤ {maximumPeakIncreaseCfs} ft³/s</small></dd>
        </div>
      </dl>
      <figure className={controls.storms}>
        <figcaption>{copy["projects-peaks"]} · ft³/s</figcaption>
        <dl>
          {plan.peakChanges.map((value, index) => (
            <div key={storms[index]} data-missed={value > maximumPeakIncreaseCfs}>
              <dt>{storms[index]}</dt>
              <dd>
                <svg viewBox="0 0 36 44" aria-hidden="true">
                  <path d="M18,2 Q3,18 3,27 a15,15 0 0,0 30,0 Q33,18 18,2Z"
                    fill="currentColor" fillOpacity=".14" stroke="currentColor" strokeWidth="2.5"/>
                  <path d="M18 19v14m-6-6 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.5"
                    strokeLinecap="round" strokeLinejoin="round" transform={value > 0 ? "rotate(180 18 26)" : undefined} />
                </svg>
                {change(value)}
              </dd>
            </div>
          ))}
        </dl>
      </figure>
      {screens.map(({ budgetUSD, qualifying }, index) => (
        <strong key={budgetUSD} data-budget={index} className={controls.verdict}
          data-missed={!qualifying.includes(plan.id)}>
          {qualifying.includes(plan.id) ? copy["projects-pass"] : [
            plan.costUSD > budgetUSD && copy["projects-cedar-over"],
            plan.reduction < minimumReductionPercent && copy["projects-cedar-short"],
            peak > maximumPeakIncreaseCfs && copy["projects-cedar-rise"],
          ].filter(Boolean).join(" · ")}
        </strong>
      ))}
    </>
  );
}

export function CedarTrace() {
  return (
    <div className={controls.cedar}>
      <BudgetPicker />
      <p>{copy["projects-cedar-rules"]}</p>
      <fieldset className={controls.picker}>
        <legend>{copy["projects-cedar-select"]}</legend>
        <div className={controls.options}>
          {examples.map((plan, index) => (
            <Choice group="cedar" key={plan.id} label={plan.id} index={index}>
              <StormResult plan={plan} />
            </Choice>
          ))}
        </div>
      </fieldset>
      <details className={controls.evidence}>
        <summary>{copy["projects-peaks"]}</summary>
        <p>{copy["projects-unit"]}</p>
        <p className={styles.threshold}>{cedar.designs[0].id} · {storms[2]} · {cedar.longStorm.baselineCfs} → {cedar.longStorm.peakCfs} ft³/s</p>
        <table aria-label={copy["projects-peaks"]}>
          <thead><tr><th scope="col">{copy["projects-design"]}</th>
            {storms.map((storm) => <th key={storm} scope="col">{storm}</th>)}
          </tr></thead>
          <tbody>{cedar.designs.map(({ id, peakChanges }) => (
            <tr key={id}><th scope="row">{id}</th>
              {peakChanges.map((value, i) => <td key={storms[i]}>{change(value)}</td>)}
            </tr>
          ))}</tbody>
        </table>
        {screens.map(({ budgetUSD, qualifying }, index) => (
          <table key={budgetUSD} data-budget={index}>
            <caption>{copy["projects-cedar-rules"]}</caption>
            <thead><tr>
              <th scope="col">{copy["projects-design"]}</th>
              <th scope="col">{copy["projects-cost"]}<small>≤ {dollars.format(budgetUSD)}</small></th>
              <th scope="col">{copy["projects-cut"]}<small>≥ {minimumReductionPercent}%</small></th>
              <th scope="col">{copy["projects-peak"]}<small>≤ {maximumPeakIncreaseCfs} ft³/s</small></th>
            </tr></thead>
            <tbody>{examples.map(plan => (
              <tr key={plan.id} className={qualifying.includes(plan.id) ? styles.passes : undefined}>
                <th scope="row">{plan.id}{qualifying.includes(plan.id) && <small>{copy["projects-pass"]}</small>}</th>
                <td>{dollars.format(plan.costUSD)}</td>
                <td>{plan.reduction.toFixed(3)}%</td>
                <td>{change(Math.max(...plan.peakChanges))}</td>
              </tr>
            ))}</tbody>
          </table>
        ))}
      </details>
    </div>
  );
}

const maximum = Math.max(...road.cases.flatMap(({ baseline, candidate }) => [...baseline, ...candidate]));
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const labels = [copy["projects-case-low"], copy["projects-case-mid"], copy["projects-case-high"], copy["projects-case-future"]];
const scenarios = road.cases.map(({ id, baseline, candidate }, index) => ({
  id, label: labels[index], baseline, candidate,
  difference: 100 * (sum(candidate) / sum(baseline) - 1),
}));

// Rotate the 4 by 12 road mask and use one brightness scale across all eight strips.
function Strip({ values, label }: { values: number[]; label: string }) {
  return (
    <figure className={controls.strip}>
      <figcaption>{label} <strong>{sum(values).toFixed(3)}</strong></figcaption>
      <svg viewBox="0 0 120 40" aria-hidden="true">
        {values.map((value, index) => (
          <rect key={index} x={Math.floor(index / 4) * 10 + .6} y={(3 - index % 4) * 10 + .6}
            width="8.8" height="8.8" rx=".8" fill="currentColor" fillOpacity={Math.sqrt(value / maximum)}>
            <title>{value}</title>
          </rect>
        ))}
      </svg>
    </figure>
  );
}

export function Ridgeway() {
  return (
    <>
      <fieldset className={controls.picker}>
        <legend>{copy["projects-road-select"]}</legend>
        <div className={`${controls.options} ${controls.scenarios}`}>
          {scenarios.map(({ id, label, baseline, candidate, difference }, index) => (
            <Choice group="road" key={id} label={label} index={index}>
              <div className={controls.maps}>
                <Strip label={copy["projects-baseline"]} values={baseline} />
                <Strip label={copy["projects-candidate"]} values={candidate} />
              </div>
              <div className={controls.reading}>
                <strong>{change(difference)}%</strong>
                <div>
                  {difference > road.threshold && <b>{copy["projects-road-check"]}</b>}
                  <small>{copy["projects-threshold"]} &gt; {road.threshold}%</small>
                </div>
              </div>
            </Choice>
          ))}
        </div>
      </fieldset>
      <p className={controls.key}>{copy["projects-map-key"]}</p>
      <details className={controls.evidence}>
        <summary>{copy["projects-road-all"]}</summary>
        <table aria-label={copy["projects-road-all"]}>
          <thead><tr><th scope="col">{copy["projects-scenario"]}</th>
            <th scope="col">{copy["projects-baseline"]}</th>
            <th scope="col">{copy["projects-candidate"]}</th>
            <th scope="col">{copy["projects-change"]}</th>
          </tr></thead>
          <tbody>{scenarios.map(({ id, label, baseline, candidate, difference }) => (
            <tr key={id}>
              <th scope="row">{label}</th>
              <td>{sum(baseline).toFixed(3)}</td>
              <td>{sum(candidate).toFixed(3)}</td>
              <td>{change(difference)}%</td>
            </tr>
          ))}</tbody>
        </table>
      </details>
    </>
  );
}

export function HeroHold() {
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
          <input type="radio" name="plan" id={`plan-${index}`} data-sky-value={index} defaultChecked={index === 0} />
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
