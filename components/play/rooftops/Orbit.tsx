"use client";

import { useId, useState } from "react";
import sample from "@/content/presentation/play-orbit.v1.json";
import { SITE_COPY } from "@/lib/copy";
import styles from "./Orbit.module.css";

const copy = SITE_COPY.play;
const { poses, table, cameraHeight, bottle } = sample;
type Pose = (typeof poses)[number];
const arc = poses.map(p => `${p.cameraX},${p.cameraZ}`).join(" ");
const distanceMetres = poses.slice(1).reduce((total, p, i) =>
  total + Math.hypot(p.cameraX - poses[i].cameraX, p.cameraZ - poses[i].cameraZ), 0);
const frameHeight = (pose: Pose) => `${(100 * pose.height / 360).toFixed(1)}%`;

function FloorPlan({ pose, angle }: { pose: Pose; angle: number }) {
  const grid = useId();
  const distance = Math.hypot(pose.cameraX, pose.cameraZ);
  const halfView = distance * 18 / sample.focalLengthMm;
  const camera = `translate(${pose.cameraX} ${pose.cameraZ}) rotate(${-angle * 180 / Math.PI})`;
  return (
    <figure>
      <figcaption>{copy["projects-orbit-plan"]}<span>{copy["projects-orbit-span"]} {distanceMetres.toFixed(2)} m</span></figcaption>
      <svg viewBox="-2.06 -.77 4.84 3.95" role="img" aria-label={copy["projects-orbit-plan-alt"]}>
        <defs>
          <pattern id={grid} width=".5" height=".5" patternUnits="userSpaceOnUse">
            <path d="M.5 0H0V.5" stroke="#3e5161" strokeWidth=".016" fill="none" />
          </pattern>
        </defs>
        <rect x="-2.06" y="-.77" width="4.84" height="3.95" fill="#101d31" />
        <rect x="-2.06" y="-.77" width="4.84" height="3.95" fill={`url(#${grid})`} />
        <g strokeWidth=".024" stroke="#a2b4c8" fill="#253955">
          <rect x={-table.width / 2} y={-table.depth / 2} width={table.width} height={table.depth} />
          <g transform="translate(2.3 .6) rotate(20)">
            <rect x="-.25" y="-.25" width=".5" height=".5" />
            <path d="M-.18.1 0 0V-.2M0 0 .18.1" />
            <circle r=".06" fill="#ffbb70" />
          </g>
        </g>
        <g transform={camera}>
          <path d={`M0 0 ${-halfView} ${-distance}H${halfView}Z`} fill="var(--accent)" opacity=".12" />
          <path d={`M0 0V${-distance}`} stroke="var(--accent)" strokeWidth=".02" />
        </g>
        <circle r={bottle.width / 2} fill="#fd9966" stroke="#ffe5aa" strokeWidth=".025" />
        <polyline points={arc} fill="none" stroke="#d5faff" strokeDasharray=".042 .055" strokeWidth=".04" />
        {poses.map((p, i) => i % 10 === 0 && (
          <circle key={i} cx={p.cameraX} cy={p.cameraZ} r=".055" fill="var(--accent)" />
        ))}
        <g transform={camera}>
          <rect x="-.11" y="-.18" width=".22" height=".17" fill="var(--accent)" />
          <rect x="-.19" y="-.09" width=".38" height=".19" rx=".035" fill="var(--accent)" stroke="#091526" strokeWidth=".025" />
          <rect x="-.12" y="-.035" width=".17" height=".07" fill="#091526" />
          <circle cx=".115" r=".028" fill="#091526" />
        </g>
        <circle cx={pose.operatorX} cy={pose.operatorZ} r=".18" fill="#101d31" stroke="var(--accent)" strokeWidth=".032" />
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

function Lens({ pose, angle }: { pose: Pose; angle: number }) {
  const id = useId();
  const { centerX, centerY, width, height } = pose;
  const faces = tableFaces(pose, angle);
  return (
    <figure>
      <figcaption>{copy["projects-orbit-view"]}<span>{copy["projects-orbit-lens"]}</span></figcaption>
      <svg viewBox="0 0 640 360" role="img" aria-label={copy["projects-orbit-view-alt"]}>
        <defs>
          <linearGradient id={id + "wall"} x2="1" y2=".32">
            <stop stopColor="#28213a" /><stop offset=".65" stopColor="#bd6949" /><stop offset="1" stopColor="#ffc684" />
          </linearGradient>
          <linearGradient id={id + "stone"} x2=".95" y2=".25">
            <stop stopColor="#6e4140" /><stop offset=".5" stopColor="#d2875d" /><stop offset="1" stopColor="#ffe0a8" />
          </linearGradient>
          <linearGradient id={id + "glaze"}>
            <stop stopColor="#1a3f52" /><stop offset=".1" stopColor="#0a233c" />
            <stop offset=".45" stopColor="#09455a" /><stop offset=".8" stopColor="#309694" />
            <stop offset=".95" stopColor="#98c9ad" /><stop offset="1" stopColor="#337268" />
          </linearGradient>
          <radialGradient id={id + "shade"}>
            <stop stopColor="#21152b" stopOpacity=".83" /><stop offset="1" stopColor="#271829" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="640" height="360" fill={`url(#${id}wall)`} />
        <g transform={`translate(${230 * Math.sin(angle)} 0) skewX(-42)`} fill="#ffe5ae" opacity=".25">
          <rect x="190" y="-10" width="224" height="380" />
          <rect x="441" y="-10" width="178" height="380" />
          <rect x="646" y="-10" width="194" height="380" />
        </g>
        <polygon points={faces.edge} fill={angle < 0 ? "#3f2930" : "#a85739"} />
        <polygon points={faces.front} fill="#613437" />
        <polygon points={faces.top} fill={`url(#${id}stone)`} stroke="#ffeac6" strokeWidth="2" />
        <g transform={`translate(${centerX} ${centerY}) scale(${height / 160})`}>
          <ellipse cx="-52" cy="73" rx="119" ry="13" fill={`url(#${id}shade)`} />
          <ellipse cy="75" rx="55" ry="11" fill={`url(#${id}shade)`} />
          <path d="M-15-77H15V-54C15-40 42-43 42-16V71C42 83-42 83-42 71V-16C-42-43-15-40-15-54Z" fill={`url(#${id}glaze)`} />
          <ellipse cy="-77" rx="15" ry="3" fill="#143645" stroke="#91c0a2" strokeWidth="2" />
          <path d="M12-75V-55C12-36 36-44 36-15V60" stroke="#e8fff3" strokeWidth="2" opacity=".65" fill="none" />
          <path d="M-39-21V60" stroke="#d1e2dc" opacity=".36" />
          <g transform={`translate(${-42 * Math.sin(angle)} 19) scale(${Math.cos(angle)} 1)`}>
            <rect x="-21" y="-29" width="42" height="57" fill="#f5e4b9" />
            <circle cy="-9" r="10" fill="#ee6235" />
            <path d="M-21 7Q-8-6 2 2T21 2V18H-21Z" fill="#164457" />
            <path d="M-21 12Q-8 0 2 8T21 8M-21 16Q-8 4 2 12T21 12" stroke="#ffdb95" fill="none" />
          </g>
        </g>
        <path d="M20 48V20H48M592 20H620V48M620 312V340H592M48 340H20V312" stroke="#fff3d6" strokeWidth="3" fill="none" />
        <rect x={centerX - width / 2} y={centerY - height / 2} width={width} height={height} strokeDasharray="7 5" strokeWidth="2" stroke="#fff3d6" fill="none" />
      </svg>
    </figure>
  );
}

export function Orbit() {
  const [index, setIndex] = useState(0);
  const pose = poses[index];
  const angle = Math.atan2(pose.cameraX, pose.cameraZ);
  const id = useId();
  return (
    <div className={styles.orbit}>
      <div className={styles.stage}>
        <FloorPlan pose={pose} angle={angle} />
        <Lens pose={pose} angle={angle} />
      </div>
      <div className={styles.transport}>
        <label htmlFor={id}>{copy["projects-orbit-time"]} <b aria-hidden="true">{pose.seconds.toFixed(1)} s</b></label>
        <span>{copy["projects-orbit-height"]} <b>{frameHeight(pose)}</b></span>
        <input type="range" data-orbit-scrub="" data-sky-value={index} id={id}
          min={0} max={poses.length - 1} step={1} value={index}
          aria-valuetext={`${pose.seconds.toFixed(1)} s · ${copy["projects-orbit-height"]} ${frameHeight(pose)}`}
          onChange={event => {
            // The containing room reads this value during the same event.
            event.currentTarget.dataset.skyValue = event.currentTarget.value;
            setIndex(event.currentTarget.valueAsNumber);
          }} />
      </div>
      <details>
        <summary>{copy["projects-orbit-positions"]}</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">{copy["projects-orbit-elapsed"]}</th>
              <th scope="col">{copy["projects-orbit-x"]}</th>
              <th scope="col">{copy["projects-orbit-z"]}</th>
              <th scope="col">{copy["projects-orbit-height"]}</th>
            </tr>
          </thead>
          <tbody>
            {poses.map((p, i) => (
              <tr key={i} data-current={i === index || undefined}>
                <th scope="row">{p.seconds.toFixed(1)}</th>
                <td>{p.cameraX.toFixed(2)}</td>
                <td>{p.cameraZ.toFixed(2)}</td>
                <td>{frameHeight(p)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
