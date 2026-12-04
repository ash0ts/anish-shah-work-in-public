import type { ReactNode } from "react";
import { RIG_OBJECT_CONTRACT } from "@/lib/rig-object-contract";
import { rigInspectHref, rigObjectHref, sceneGuitars, type RigSceneState, type RigView, type RigWorkbench } from "@/lib/rig-scene";
import type { GearItem } from "@/types/gear";
import { Guitar, Headphones, KoAmp, KoPedal, Op1Field, OrangeAmp } from "./RigIllustrations";
import { RigFigureLink } from "./RigFigureLink";
import { faceplateName, rigCopy as copy } from "./rig-copy";
import styles from "./RigDiagram.module.css";

type Props = { rig: RigWorkbench; scene: RigSceneState; view: RigView };
type DeviceLink = (item: GearItem, artwork: ReactNode, active?: boolean) => ReactNode;

// Drawing coordinates only. rigWorkbench owns which edges are present and why.
const INPUT_X = { fgn: 22, duo: 114 } as const;
const AUDIO_GEOMETRY: Record<string, { path: string; end: readonly [number, number] }> = {
  "board-orange": { path: "M770 389H799Q814 389 814 370V197Q814 168 845 168H933Q956 168 956 195V246", end: [956, 246] },
  "board-opus": { path: "M573 408V272Q573 254 558 254", end: [558, 254] },
  "opus-op1": { path: "M770 389H786Q799 389 799 371V231Q799 218 828 218", end: [828, 218] },
  "op1-phones": { path: "M995 238C1012 238 1010 287 981 288H915Q900 288 900 308V369", end: [900, 369] },
  "op1-ep35": { path: "M995 238C1012 238 1010 288 984 288H955Q947 288 947 307V340", end: [947, 340] },
};

const CONTROL_GEOMETRY: Record<string, string> = {
  "g3-op1-control": "M754 423H801Q816 423 816 402V257Q816 248 828 248",
  "ep127-control": "M889 468Q976 468 973 403",
};

function Footprint({ item, active, link, preset }: { item: GearItem; active: boolean; link?: DeviceLink; preset?: number }) {
  const f = item.footprint!;
  const w = f.rotation === 90 ? f.h : f.w;
  const h = f.rotation === 90 ? f.w : f.h;
  const compact = h < 32 || w < 31;
  const shortName = faceplateName(item);
  const labelSize = Math.min(16, Math.max(9, (w - 12) / (shortName.length * .55)));
  const isSwitcher = item.id === "gigrig-g3s";
  const isExpression = item.id === "lehle-dual-expression";
  const artwork = <>
    <rect width={w} height={h} y="3" rx="5" fill="#181b19" />
    <rect className={styles.deviceFace} width={w} height={h - 2} rx="5" fill={f.color} />
    <path d={`M6 2H${w - 6}`} stroke="#fff" opacity=".48" />
    {!compact && [[6, 7], [w - 6, 7], [6, h - 9], [w - 6, h - 9]].map(([x, y]) =>
      <circle key={`${x}-${y}`} cx={x} cy={y} r="1.4" className={styles.screw} />)}
    {Array.from({ length: f.knobs }, (_, i) => {
      const columns = Math.min(f.knobs, w > 96 ? 4 : 3);
      const column = i % columns;
      const x = 12 + column * ((w - 24) / Math.max(1, columns - 1)) + (columns === 1 ? (w - 24) / 2 : 0);
      const y = 13 + Math.floor(i / columns) * 14;
      return <g key={i}><circle cx={x} cy={y} r="5.2" fill="#e2e2d8" stroke="#343731" /><path d={`M${x} ${y - 4}v4`} stroke="#343731" /></g>;
    })}
    {Array.from({ length: f.switches }, (_, i) => <circle key={i} cx={w * ((i + 1) / (f.switches + 1))} cy={h - 14} r="5.2" className={styles.stomp} />)}
    {item.loop ? <g className={styles.loopMark}>
      <rect x="7" y={h - 30} width="23" height="14" rx="2" />
      <text x="18.5" y={h - 23} textAnchor="middle" dominantBaseline="central">{String(item.loop).padStart(2, "0")}</text>
    </g> : null}
    {isSwitcher ? <g className={styles.switcherArt}>
      <text x="20" y="72">G3S</text><rect x="85" y="51" width="132" height="24" rx="2" />
      {Array.from({ length: 14 }, (_, i) => <circle key={i} cx={35 + (i % 7) * 61} cy={i < 7 ? 27 : 103} r="7.5" data-engaged={(i + 7) % 14 + 1 === preset} />)}
    </g> : isExpression ? <g className={styles.expressionArt}>
      <rect x="13" y="13" width={w - 26} height={h - 26} rx="12" />
      {Array.from({ length: 7 }, (_, i) => <path key={i} d={`M23 ${34 + i * 22}h${w - 46}`} />)}
    </g> : null}
    {!isSwitcher && !isExpression && w >= 35 ? <g className={styles.stamp}>
      <rect x="4" y={compact ? h / 2 - 7 : Math.round(h * .58) - 10} width={w - 8} height={compact ? 14 : 20} rx="1.5" />
      <text x={w / 2} y={compact ? h / 2 : Math.round(h * .58)} dominantBaseline="central" textAnchor="middle" fontSize={labelSize}
        textLength={shortName.length * 5.5 > w - 12 ? w - 12 : undefined} lengthAdjust="spacingAndGlyphs">{shortName}</text>
    </g> : null}
  </>;
  return <g transform={`translate(${f.x} ${f.y})`} data-device={link ? item.id : undefined} data-active={active}>
    {link ? link(item, artwork, active) : artwork}
  </g>;
}

export function RigScene({ rig, scene, view }: Props) {
  const lifted = view.deck === "lower";
  const displayed = new Set(rig.visibleDevices.map(item => item.id));
  const active = (item: GearItem) => Boolean(item.loop && rig.active.has(item.loop));
  const drawDevice: DeviceLink = (item, artwork, engaged) => {
    const object = RIG_OBJECT_CONTRACT.find(entry => entry.gearId === item.id);
    return <RigFigureLink href={object ? rigObjectHref(object, view, scene) : rigInspectHref(item.id, view, scene)} className={styles.deviceLink}
      data-rig-object={object?.id} data-selected={rig.selected?.id === item.id}
      aria-current={rig.selected?.id === item.id ? "true" : undefined}
      aria-label={`${item.brand} ${item.model} · ${copy(`rig-${item.status}-label`)}${item.loop ? ` · ${copy(engaged ? "rig-active-label" : "rig-bypassed-label")}` : ""}`}>
      {artwork}
    </RigFigureLink>;
  };
  const device = (id: string, artwork: ReactNode) => drawDevice(rig.items.get(id)!, artwork);
  const output = new Set(rig.overview.slice(2));

  return <svg className={styles.diagram} viewBox="0 0 1020 570" role="group"
    aria-labelledby="rig-art-title rig-art-desc" data-rig-diagram data-deck={view.deck} data-scene={scene.scene} data-guitar={scene.guitar}>
    <title id="rig-art-title">{copy("rig-board-title")}</title><desc id="rig-art-desc">{copy("rig-scene-alt")}</desc>
    <defs>
      <pattern id="rig-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#aea99c" strokeWidth=".6" opacity=".52" /></pattern>
      <pattern id="rig-weave" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 0h5M0 0v5" fill="none" stroke="#655e45" opacity=".5" /></pattern>
      <pattern id="rig-grille" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#a6af99" opacity=".55" /></pattern>
      <pattern id="rig-slots" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M0 3h16m-16 1h16" stroke="#454944" strokeWidth="1" /></pattern>
      <linearGradient id="rig-case" x2="0" y2="1"><stop stopColor="#696e66" /><stop offset="1" stopColor="#383d38" /></linearGradient>
      <linearGradient id="rig-rail" x2="0" y2="1"><stop stopColor="#e1e0d7" /><stop offset="1" stopColor="#9b9c92" /></linearGradient>
    </defs>
    <g aria-hidden="true" pointerEvents="none">
      <rect width="1020" height="570" className={styles.paper} />
      <rect x="12" y="12" width="996" height="546" fill="url(#rig-grid)" />
      <path d="M12 25V12h13m970 0h13v13M12 545v13h13m970 0h13v-13" className={styles.crop} />
      <text x="28" y="41" className={styles.index}>{copy("rig-scene-input-label")}</text>
      <text x="833" y="41" className={styles.index}>{copy("rig-scene-out-label")}</text>
    </g>

    <g transform="translate(220 77)">
      {drawDevice(rig.board, <>
        <rect x="-4" y="6" width="558" height="463" rx="12" fill="#1c201d" opacity=".2" />
        <rect x="-8" y="-8" width="566" height="476" rx="12" fill="url(#rig-case)" stroke="#272c27" strokeWidth="2" />
        <rect x="-5" y="-5" width="560" height="469" rx="9" fill="none" stroke="#a4a69c" strokeWidth="2" />
        <path d="M217 466v6q0 8 8 8h98q8 0 8-8v-6" fill="none" stroke="#353a34" strokeWidth="6" />
      </>)}
      <g className={styles.underlay} aria-hidden={!lifted || undefined}>
        <rect x="0" y="0" width="550" height="322" rx="6" fill="#272e2c" />
        <rect x="0" y="0" width="550" height="322" rx="6" fill="url(#rig-slots)" />
        <path d="M18 150h488m-462 58h214m149 0h96M97 35v249m310-245v247" stroke="#778074" strokeDasharray="4 5" fill="none" opacity=".6" />
        {[62, 489].map(x => <g key={x}><path d={`M${x} 5l18 65-8 8-18-66Z`} fill="url(#rig-rail)" stroke="#363c35" /><circle cx={x + 6} cy="18" r="3" className={styles.screw} /></g>)}
        {[...rig.items.values()].filter(item => item.placement === "lower" && item.footprint).map(item =>
          <Footprint key={item.id} item={item} active={active(item)} link={displayed.has(item.id) ? drawDevice : undefined} />)}
      </g>
      <g className={styles.lid} aria-hidden={lifted || undefined}>
        <rect className={styles.lidSurface} x="0" y="0" width="550" height="322" rx="4" />
        <rect x="0" y="0" width="550" height="322" rx="4" fill="url(#rig-slots)" />
        <path d="M0 9h550M0 318h550" className={styles.rail} />
        <g className={styles.lidGear}>
          {[...rig.items.values()].filter(item => item.placement === "upper" && item.footprint).map(item =>
            <Footprint key={item.id} item={item} active={active(item)} link={displayed.has(item.id) ? drawDevice : undefined} />)}
        </g>
        <g className={styles.braces}><path d="M10 20 540 305M540 20 10 305M12 163h526" fill="none" stroke="#a2a296" strokeWidth="6" /></g>
      </g>
      <g pointerEvents="none" aria-hidden="true">
        <path d="M1 322h548" className={styles.rail} />
        {[37, 444].map(x => <g key={x}><rect x={x} y="-5" width="69" height="11" rx="3" fill="url(#rig-rail)" stroke="#6a6e65" /><circle cx={x+8} cy="0" r="2" className={styles.screw} /><circle cx={x+60} cy="0" r="2" className={styles.screw} /></g>)}
      </g>
      {rig.visibleDevices.filter(item => item.placement === "both").map(item =>
        <Footprint key={item.id} item={item} active={active(item)} link={drawDevice} preset={view.preset} />)}
    </g>

    {(["fgn", "duo"] as const).map(guitar => <g key={guitar} className={styles.input} data-rig-input-selected={scene.guitar === guitar}>
      <g transform={`translate(${INPUT_X[guitar]} 131) scale(.55)`}>
        {device(sceneGuitars[guitar], <Guitar duo={guitar === "duo"} />)}
      </g>
      <text className={styles.tag} textAnchor="middle" x={INPUT_X[guitar] + 39} y="455" aria-hidden="true">{copy(`rig-guitar-${guitar}-short`)}</text>
    </g>)}

    {output.has("orange-crush-20rt") ? <g transform="translate(821 226) scale(.64)">{device("orange-crush-20rt", <OrangeAmp />)}</g> : null}
    {output.has("op1-field") ? <g transform="translate(828 204) scale(.57)">{device("op1-field", <Op1Field />)}</g> : null}
    {output.has("headphones") ? <g transform="translate(871 354) scale(.94)" aria-hidden="true"><Headphones /></g> : null}
    {output.has("te-ep35") ? <g transform="translate(882 311) scale(.75)">{device("te-ep35", <KoAmp />)}</g> : null}
    {rig.controls.some(edge => edge.from === "te-ep127") ? <g transform="translate(834 463) scale(.7)">{device("te-ep127", <KoPedal />)}</g> : null}

    <g aria-hidden="true" pointerEvents="none">
      {rig.audio.filter(edge => !edge.internal || lifted).map(edge => {
        const jack = INPUT_X[scene.guitar] + 54;
        const { path, end } = edge.id === "guitar-board"
          ? { path: `M${jack} 360C${jack + 16} 429 187 421 220 389`, end: [220, 389] }
          : AUDIO_GEOMETRY[edge.id];
        return <g key={edge.id} className={edge.internal ? styles.internalAudio : styles.externalAudio}>
          <path d={path} className={styles.cableUnder} />
          <path d={path} data-cable={edge.id} className={styles.audioCable} />
          <circle cx={end[0]} cy={end[1]} r="4" className={styles.jack} />
        </g>;
      })}
      {rig.controls.map(edge => <path key={edge.id} d={CONTROL_GEOMETRY[edge.id]} data-cable={edge.id}
        className={styles.controlCable} strokeDasharray={edge.kind === "wireless" ? "1 7" : "8 6"} />)}
      <text className={styles.port} x="205" y="376">A</text>
      <text className={styles.port} x="778" y="379">{scene.scene === "home" ? "B" : "G"}</text>
    </g>
  </svg>;
}
