"use client";

import { Fragment, useEffect, useId, useState, useSyncExternalStore } from "react";
import sample from "@/content/presentation/play-orbit.v1.json";
import { SITE_COPY } from "@/lib/copy";
import { Bottle } from "./FlowBlock";
import styles from "./Orbit.module.css";

const copy = SITE_COPY.play;
const { plans, table, cameraHeight, bottle, cameraRadius, operatorRadius, margin } = sample;
const [lamp, , gearCase] = sample.obstacles;
const paths = [plans[2], plans[1], plans[0]];
const sides = ["left", "center", "right"] as const;
type Plan = (typeof plans)[number];
type Pose = Plan["poses"][number];
const last = paths[0].poses.length - 1;
const keyPose = (plan: Plan) => plan.side === "right" ? last : last / 2;

// All plan geometry is in meters. The lens looks along the local −Z axis.
// Each ring includes the equipment or body radius and the planner's margin.
function FloorPlan({ plan, pose }: { plan: Plan; pose: Pose }) {
  const grid = useId();
  const path = plan.poses.map(p => [p.cameraX, p.cameraZ].join(",")).join(" ");
  const operator = plan.poses.map(p => [p.operatorX, p.operatorZ].join(",")).join(" ");
  const aim = `rotate(${-pose.bearing})`;
  const obstacle = plan.violations[0]?.obstacle;
  const clear = "#d9ff8e", blocked = "#ff9473";
  const show = (key: string) => key === obstacle ? blocked : "#c2d0ce";
  return (
    <figure className={styles.plan}>
      <figcaption>
        <span>{copy["projects-orbit-plan"]}</span>
        <span>{copy["projects-orbit-map-note"]}</span>
      </figcaption>
      <svg viewBox="-3.58 -1.12 7.16 5.1" role="img" aria-label={copy["projects-orbit-plan-alt"]}>
        <defs>
          <pattern id={grid} width=".5" height=".5" patternUnits="userSpaceOnUse">
            <path d="M0 .5V0H.5" fill="none" stroke="#414d4b" strokeWidth=".012" />
          </pattern>
        </defs>
        <rect x="-3.58" y="-1.12" width="7.16" height="5.1" fill="#1b2729" />
        <rect x="-3.58" y="-1.12" width="7.16" height="5.1" fill={`url(#${grid})`} />
        <path d="M2.3 .6L-1.55 -1.11H-3.56V.8Z" fill="#f9c469" opacity=".12" />
        <g transform={`translate(${pose.cameraX} ${pose.cameraZ}) ${aim}`}>
          <path d={`M0 0L${-.75 * plan.radius} ${-plan.radius}h${1.5 * plan.radius}Z`} fill="#97ede8" opacity=".13" />
          <path d={`M0 0V${-plan.radius}`} stroke="#93dad6" strokeWidth=".017" strokeDasharray=".06 .04" />
        </g>
        <rect x={-table.width / 2} y={-table.depth / 2} width={table.width} height={table.depth}
          fill="#99664b" stroke="#fcc695" strokeWidth=".024" rx=".06" />
        <circle r=".134" fill="#0a3437" stroke="#ffe7ab" strokeWidth=".03" />
        <circle r=".051" fill="#a3cdba" />
        <g transform={`translate(${lamp.x} ${lamp.z}) rotate(${lamp.yawDeg})`} stroke={show(lamp.key)} strokeWidth=".034">
          <rect x={-lamp.width / 2} y={-lamp.depth / 2} width={lamp.width} height={lamp.depth} rx=".05" fill="#172025" />
          <path d="M-.36 -.26L0 0L-.36 .26ZM0 0H.15" fill="#f6c268" />
          <path d="M.06 -.12L.19 -.17V.17L.06 .12Z" fill={show(lamp.key)} />
        </g>
        <g transform={`translate(${gearCase.x} ${gearCase.z})`} stroke={show(gearCase.key)} strokeWidth=".03" fill="#151b20">
          <rect x={-gearCase.width / 2} y={-gearCase.depth / 2} width={gearCase.width} height={gearCase.depth} rx=".035" />
          <path d="M-.1 -.225V.225M.1 -.225V.225M-.07 .225V.29H.07V.225" />
        </g>
        <polyline points={operator} fill="none" stroke={plan.valid ? clear : blocked} strokeWidth=".04" strokeDasharray=".09 .08" />
        <polyline points={path} fill="none" stroke="#afeeff" strokeWidth=".045" />
        <g transform={`translate(${pose.operatorX} ${pose.operatorZ}) ${aim}`}>
          <circle r={operatorRadius + margin} fill={pose.operatorHit ? "#992e18ac" : "#243637ac"} stroke={pose.operatorHit ? blocked : clear} strokeWidth=".035" />
          <rect x="-.24" y="-.08" height=".16" width=".48" rx=".08" fill={pose.operatorHit ? blocked : clear} />
          <circle r=".135" fill="#e9c7a6" stroke="#172025" strokeWidth=".035" />
        </g>
        <g transform={`translate(${pose.cameraX} ${pose.cameraZ}) ${aim}`}>
          <circle r={cameraRadius + margin} fill={pose.cameraHit ? blocked : "#afeeff"} />
          <path d="M-.13 -.05H.13V.09H-.13ZM-.06 -.06V-.14H.06V-.06Z" fill="#152126" />
        </g>
        <g textAnchor="middle" fontSize=".22" fontWeight="600" stroke="#192426" strokeWidth=".075" paintOrder="stroke" fill="#fff5db">
          <text y="-.55">{copy["projects-orbit-bottle"]}</text>
          <text x={lamp.x} y="-.12" fill={show(lamp.key)}>{copy["projects-orbit-lamp"]}</text>
          <text y="3.55" fill={show(gearCase.key)}>{copy["projects-orbit-case"]}</text>
          <text x={pose.operatorX + (pose.operatorX < 0 ? .68 : -.68)} y={pose.operatorZ + .15}>{copy["projects-orbit-operator"]}</text>
        </g>
      </svg>
    </figure>
  );
}

// Perspective of the table under the same 50 mm equivalent lens. Its four
// corners change depth during the arc even as the bottle stays near center.
function tableFaces(pose: Pose, angle: number) {
  const range = Math.hypot(pose.cameraX, pose.cameraZ);
  const tilt = Math.atan2(table.height + bottle.height / 2 - cameraHeight, range);
  const focal = 640 * sample.focalLengthMm / 36;
  const w = table.width / 2, d = table.depth / 2;
  function project(x: number, z: number, height = table.height) {
    const along = range - x * Math.sin(angle) - z * Math.cos(angle);
    const across = x * Math.cos(angle) - z * Math.sin(angle);
    const y = height - cameraHeight;
    const depth = along * Math.cos(tilt) + y * Math.sin(tilt);
    const up = y * Math.cos(tilt) - along * Math.sin(tilt);
    return `${(320 + focal * across / depth).toFixed(2)},${(180 - focal * up / depth).toFixed(2)}`;
  }
  const side = angle < 0 ? -w : w;
  return {
    top: [project(-w, -d), project(w, -d), project(w, d), project(-w, d)].join(" "),
    front: [project(-w, d), project(w, d), project(w, d, 0), project(-w, d, 0)].join(" "),
    edge: [project(side, -d), project(side, d), project(side, d, 0), project(side, -d, 0)].join(" "),
  };
}

function Lens({ pose }: { pose: Pose }) {
  const angle = pose.bearing * Math.PI / 180;
  const id = useId();
  const { centerX, centerY, width, height } = pose;
  const faces = tableFaces(pose, angle);
  return (
    <figure className={styles.lens}>
      <figcaption>
        <span>{copy["projects-orbit-sketch"]}</span>
        <b>{Number(pose.seconds.toFixed(2))} s</b>
      </figcaption>
      <svg viewBox="0 0 640 360" role="img" aria-label={copy["projects-orbit-view-alt"]}>
        <defs>
          <linearGradient id={id + "wall"} x2=".95" y2=".3">
            <stop stopColor="#231b2e" /><stop offset=".41" stopColor="#9a4333" />
            <stop offset=".84" stopColor="#de885c" /><stop offset="1" stopColor="#fcbb78" />
          </linearGradient>
          <linearGradient id={id + "stone"} x2=".95" y2=".25">
            <stop stopColor="#643035" /><stop offset=".5" stopColor="#db8d5f" /><stop offset="1" stopColor="#ffe6ad" />
          </linearGradient>
          <linearGradient id={id + "beam"} x2=".8" y2="1">
            <stop stopColor="#ffb966" stopOpacity=".24" /><stop offset="1" stopColor="#ffe8b3" stopOpacity=".82" />
          </linearGradient>
          <radialGradient id={id + "vignette"} r=".7">
            <stop offset=".5" stopColor="#0d0c1c" stopOpacity="0" /><stop offset="1" stopColor="#0d0c1c" stopOpacity=".57" />
          </radialGradient>
        </defs>
        <rect width="640" height="360" fill={`url(#${id}wall)`} />
        <g transform={`translate(${370 * Math.sin(angle)} 0) skewX(-37)`} fill={`url(#${id}beam)`}>
          <rect x="230" y="-10" width="210" height="380" />
          <rect x="461" y="-10" width="210" height="380" />
          <rect x="692" y="-10" width="210" height="380" />
        </g>
        <polygon points={faces.edge} fill={angle < 0 ? "#3f2930" : "#a85739"} />
        <polygon points={faces.front} fill="#613437" />
        <polygon points={faces.top} fill={`url(#${id}stone)`} stroke="#ffeac6" strokeWidth="2" />
        <rect width="640" height="360" fill={`url(#${id}vignette)`} />
        <Bottle angle={angle} x={centerX} y={centerY} width={height * .525} height={height} />
        <path d="M20 48V20H48M592 20H620V48M620 312V340H592M48 340H20V312" stroke="#fff3d6" strokeWidth="2" fill="none" />
        <rect className={styles.box} x={centerX - width / 2} y={centerY - height / 2} width={width} height={height}
          strokeDasharray="7 5" strokeWidth="2"
          stroke="#fffbf1" fill="none" />
      </svg>
    </figure>
  );
}

function Stage({ side, index }: { side: number; index: number }) {
  const plan = paths[side];
  const pose = plan.poses[index];
  return (
    <div className={styles.stage} data-clear={plan.valid}>
      <FloorPlan plan={plan} pose={pose} />
      <Lens pose={pose} />
      <div className={styles.verdict} role="status">
        <strong>{copy[plan.valid ? "projects-orbit-open" : "projects-orbit-block"]}</strong>
        <span>{copy[`projects-orbit-result-${sides[side]}`]}</span>
      </div>
    </div>
  );
}

const noSubscription = () => () => {};

export function Orbit() {
  const [side, setSide] = useState(1);
  // Show the most revealing pose until the user plays or scrubs the move.
  const [cursor, setCursor] = useState<number | null>(null);
  const index = cursor ?? keyPose(paths[side]);
  const [start, setStart] = useState<number | null>(null);
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);
  const { poses } = paths[side];
  const id = useId();

  // One complete five-second move, only when asked. The scrubber also
  // works without playback, including when motion reduction is enabled.
  useEffect(() => {
    if (start === null) return;
    const origin = performance.now() - poses[start].seconds * 1000;
    let current = start;
    let timer: number;
    function advance() {
      const elapsed = (performance.now() - origin) / 1000;
      while (current < last && poses[current + 1].seconds <= elapsed) current++;
      setCursor(current);
      if (current === last) setStart(null);
      else timer = window.setTimeout(advance, Math.ceil((poses[current + 1].seconds - elapsed) * 1000));
    }
    const hide = () => { if (document.hidden) setStart(null); };
    advance();
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [start, poses]);

  return (
    <>
      <p className={styles.brief}>{copy["projects-orbit-intro"]}</p>
      <fieldset className={styles.routes} aria-label={copy["projects-orbit-side"]}>
        {sides.map((name, i) => (
          <Fragment key={name}>
            <input type="radio" name="orbit-side" id={id + name} data-sky-value={name}
              checked={side === i} onChange={() => {
                setStart(null);
                setSide(i);
                setCursor(null);
              }} />
            <label htmlFor={id + name}>{copy[`projects-orbit-${name}`]}</label>
            {!ready && <Stage side={i} index={keyPose(paths[i])} />}
          </Fragment>
        ))}
        {ready && <Stage side={side} index={index} />}
      </fieldset>
      {ready && (
        <div className={styles.transport}>
          <button className={styles.play} type="button" onClick={() => setStart(start === null ? (cursor === last ? 0 : cursor ?? 0) : null)}>
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path fill="currentColor" d={start !== null ? "M2 0H5V14H2ZM9 0H12V14H9Z" : "M1 0L14 7L1 14Z"} />
            </svg>
            {copy[start !== null ? "projects-orbit-pause" : "projects-orbit-play"]}
          </button>
          <input type="range" data-orbit-scrub="" data-sky-value={index} aria-label={copy["projects-orbit-time"]}
            min={0} max={last} step={1} value={index} aria-valuetext={`${poses[index].seconds} s`}
            onChange={event => {
              setStart(null);
              event.currentTarget.dataset.skyValue = event.currentTarget.value;
              setCursor(event.currentTarget.valueAsNumber);
            }} />
        </div>
      )}
    </>
  );
}
