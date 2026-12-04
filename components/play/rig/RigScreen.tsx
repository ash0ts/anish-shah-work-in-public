import Link from "next/link";
import { SupportingDisclosureBehavior } from "@/components/SupportingDisclosureBehavior";
import { rigHref, rigInspectHref, rigWorkbench, sceneModes, type RigSceneState, type RigView, type RigWorkbench } from "@/lib/rig-scene";
import type { GearItem, GearManifest, RigPrograms } from "@/types/gear";
import { ROOM_OBJECT_BY_ID } from "../room-platform/room-registry";
import { MatchCutSurface } from "../room-screens/MatchCutSurface";
import { ScreenNavigation } from "../room-screens/ScreenNavigation";
import { faceplateName, rigCopy as copy } from "./rig-copy";
import { RigScene } from "./RigScene";
import { RigReference } from "./RigReference";
import styles from "./RigScreen.module.css";

type Selection = { view: RigView; scene: RigSceneState };

function rigName(rig: RigWorkbench, id: string) {
  if (id === rig.board.id) return copy("rig-scene-board-label");
  if (id === "headphones") return copy("rig-scene-headphones-label");
  const item = rig.items.get(id)!;
  if (id === "fgn-dark-odyssey") return item.brand;
  if (id === "orange-crush-20rt") return `${item.brand} ${item.model}`;
  return item.model;
}

function GearInspection({ item, rig }: { item: GearItem; rig: RigWorkbench }) {
  const ports: { direction: "input" | "out"; port: string; peer: string; control?: "midi" | "wireless" }[] = [];
  for (const edge of rig.audio) {
    if (item.id === edge.to) ports.push({ direction: "input", port: edge.toPort, peer: edge.from });
    const exitsBoard = item.id === rig.board.id && !edge.internal && (edge.from === "gigrig-g3s" || edge.from === "two-notes-opus");
    if (item.id === edge.from || exitsBoard) ports.push({ direction: "out", port: edge.fromPort, peer: edge.to });
  }
  for (const edge of rig.controls) {
    if (item.id === edge.from) ports.push({ direction: "out", port: edge.fromPort, peer: edge.to, control: edge.kind });
    if (item.id === edge.to) ports.push({ direction: "input", port: edge.toPort, peer: edge.from, control: edge.kind });
  }
  return <div className={styles.inspection} data-rig-inspection={item.id}>
    <p className={styles.eyebrow}>{item.brand}</p>
    <h3>{item.model}</h3>
    <p className={styles.status} data-status={item.status}>{copy(`rig-${item.status}-label`)}
      {item.loop ? <> · {copy("rig-loop-label")} {item.loop} · {copy(rig.active.has(item.loop) ? "rig-active-label" : "rig-bypassed-label")}</> : null}</p>
    <p>{copy(item.noteKey)}</p>
    {ports.length ? <dl className={styles.ports}>{ports.map(({ direction, port, peer, control }) =>
      <div key={`${direction}-${port}-${peer}`}>
        <dt>{control ? `${copy(`rig-${control}-label`)} · ` : null}{copy(`rig-scene-${direction}-label`)}</dt>
        <dd>{port} <span aria-hidden="true">{direction === "input" ? "←" : "→"}</span> {rigName(rig, peer)}</dd>
      </div>)}</dl> : null}
  </div>;
}

function RigReadout({ rig, view, scene }: Selection & { rig: RigWorkbench }) {
  const gearChoices = new Set([rig.guitar.id, rig.board.id, ...rig.visibleDevices.map(item => item.id),
    ...rig.overview.slice(2), ...rig.controls.map(edge => edge.from)]);
  return <section className={styles.readout} id="rig-readout" aria-labelledby="rig-readout-title" tabIndex={-1}>
    <div aria-live="polite" aria-atomic="true" className={styles.routeReadout}>
      <p className={styles.eyebrow}>{copy("rig-readout-label")}</p>
      <h2 id="rig-readout-title">{copy(`rig-scene-${scene.scene}-label`)}</h2>
      <p className={styles.presetName} data-rig-active-preset={view.preset}>{copy(rig.preset.labelKey)}</p>
      <ol className={styles.path} aria-label={copy("rig-scene-signal-label")}>
        {rig.overview.map((id, index) => <li key={id}>
          {index > 0 ? <span aria-hidden="true">→</span> : null}{rigName(rig, id)}
        </li>)}
      </ol>
      <p className={styles.routeNote}>{copy(`rig-route-${scene.scene}-note`)}</p>
      <ul className={styles.activePedals} aria-label={copy("rig-active-label")}>
        {rig.engaged.map(item => <li key={item.id}>
          <span aria-hidden="true">{String(item.loop).padStart(2, "0")}</span> {faceplateName(item)}
        </li>)}
      </ul>
    </div>
    <div aria-live="polite" aria-atomic="true">
      {rig.selected ? <GearInspection item={rig.selected} rig={rig} /> : null}
    </div>
    <details className={styles.gearPicker}>
      <summary>{copy("rig-inspect-label")}</summary>
      <ul>{[...gearChoices].map(id => rig.items.has(id) ? <li key={id}><Link replace scroll={false} prefetch={false}
        aria-current={scene.inspect === id ? "true" : undefined} href={rigInspectHref(id, view, scene)}>{rigName(rig, id)}</Link></li> : null)}</ul>
    </details>
  </section>;
}

function Footswitches({ view, scene, programs }: Selection & { programs: RigPrograms }) {
  const href = (change: Partial<RigView>) => rigHref(view, scene, change, "rig-switches");
  const presets = (items: RigPrograms["presets"]) => <div className={styles.switchRow}>{items.map(p =>
    <Link replace href={href({ preset: p.slot })} scroll={false} prefetch={false} key={p.slot}
      data-rig-preset={p.slot} aria-current={view.preset === p.slot ? "true" : undefined}>
      <span className={styles.switchNumber}><i aria-hidden="true" />{String(p.slot).padStart(2, "0")}</span><span>{copy(p.labelKey)}</span>
    </Link>)}</div>;
  return <div className={styles.switcher} id="rig-switches">
    <div className={styles.switchTop}>
      <p className={styles.switchModel}>G3S</p>
      <nav aria-label={copy("rig-bank-label")} className={styles.banks}>
        {[1, 2].map(bank => <Link replace key={bank} href={href({ bank })} scroll={false} prefetch={false}
          aria-current={view.bank === bank ? "true" : undefined}>{copy(`rig-bank-${bank}-label`)}</Link>)}
      </nav>
    </div>
    <nav aria-label={copy("rig-presets-label")} className={styles.presets}>
      {view.bank === 1 ? presets(programs.presets.slice(7)) : <div className={styles.commandLabel}>{copy("rig-command-label")} · 08–14</div>}
      {presets(programs.presets.slice(0, 7))}
    </nav>
  </div>;
}

export function RigScreen({ manifest, programs, view, scene }: Selection & { manifest: GearManifest; programs: RigPrograms }) {
  const rig = rigWorkbench(manifest, programs, view, scene);
  const href = (change: Partial<RigView & RigSceneState>) => rigHref(view, scene, change, "workbench");
  return (
    <main className={styles.page} data-gear-rig data-room-screen data-object="rig" id="main" tabIndex={-1}>
      <ScreenNavigation object={ROOM_OBJECT_BY_ID.rig} />
      <header className={styles.header}>
        <h1>{copy("rig-screen-title")}</h1>
        <p className={styles.eyebrow}>{copy("rig-revision-label")} {manifest.build.revision} <span aria-hidden="true">·</span> {copy("rig-build-plan-label")}</p>
      </header>
      <MatchCutSurface className={styles.surface} objectId="rig" surface={ROOM_OBJECT_BY_ID.rig.matchCutSurface}>
        <section className={styles.workbench} id="workbench" aria-labelledby="rig-art-title">
          <div className={styles.toolbar} id="music-corner">
            <nav className={styles.segment} aria-label={copy("rig-scene-label")}>
              {sceneModes.map(mode => <Link replace key={mode} href={href({ scene: mode })} scroll={false} prefetch={false}
                aria-current={scene.scene === mode ? "true" : undefined}>{copy(`rig-scene-${mode}-label`)}</Link>)}
            </nav>
            <div className={styles.toolRight}>
              <nav className={styles.guitars} aria-label={copy("rig-scene-guitar-label")}>
                {(["fgn", "duo"] as const).map(guitar => <Link replace key={guitar} href={href({ guitar })} scroll={false} prefetch={false}
                  aria-label={copy(`rig-scene-${guitar}-label`)} aria-current={scene.guitar === guitar ? "true" : undefined}>{copy(`rig-guitar-${guitar}-short`)}</Link>)}
              </nav>
              <Link replace className={styles.lift} href={href({ deck: view.deck === "upper" ? "lower" : "upper" })}
                scroll={false} prefetch={false} data-rig-lift data-open={view.deck === "lower"}>
                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d={view.deck === "upper" ? "M3 12.5h12V15H3zM3 11l8.5-7 1.5 2M13 6v-3h-3" : "M3 12.5h12V15H3zM3 11h12m-3-7v5l-2-2m2 2 2-2"} />
                </svg>
                {copy(view.deck === "upper" ? "rig-lift-label" : "rig-close-label")}
              </Link>
            </div>
          </div>
          <div className={styles.visualGrid}>
            <figure className={styles.figure} id="board-title">
              <RigScene rig={rig} scene={scene} view={view} />
              <figcaption className={styles.legend}>
                <span><i aria-hidden="true" />{copy("rig-scene-signal-label")}</span>
                <span><i className={styles.loopKey} aria-hidden="true" />{copy("rig-active-label")}</span>
                {rig.controls.map(edge => <span key={edge.id}><i className={edge.kind === "wireless" ? styles.wirelessKey : styles.midiKey} aria-hidden="true" />{copy(`rig-${edge.kind}-label`)}</span>)}
                <span className={styles.boardModel}>{rig.board.model}</span>
              </figcaption>
            </figure>
            <RigReadout rig={rig} view={view} scene={scene} />
          </div>
          <Footswitches view={view} scene={scene} programs={programs} />
        </section>
      </MatchCutSurface>
      <RigReference manifest={manifest} programs={programs} rig={rig} view={view} scene={scene} />
      <SupportingDisclosureBehavior />
    </main>
  );
}
