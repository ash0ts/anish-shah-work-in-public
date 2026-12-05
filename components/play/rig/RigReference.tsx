import Link from "next/link";
import { loopItems } from "@/lib/gear-model";
import { rigInspectHref, type RigSceneState, type RigView, type RigWorkbench } from "@/lib/rig-scene";
import type { GearManifest, GearStatus, RigPrograms } from "@/types/gear";
import { rigCopy as copy } from "./rig-copy";
import styles from "./RigScreen.module.css";

type Props = { manifest: GearManifest; programs: RigPrograms; rig: RigWorkbench; view: RigView; scene: RigSceneState };
const statuses: GearStatus[] = ["owned", "incoming", "planned", "optional"];

export function RigReference({ manifest, programs, rig, view, scene }: Props) {
  const name = (id: string) => id === "headphones" ? copy("rig-scene-headphones-label") : rig.items.get(id)!.model;
  return <div className={styles.reference}>
    <details className={styles.disclosure} data-supporting-disclosure>
      <summary id="collection-title">{copy("rig-inventory-title")} <span>{manifest.items.length}</span></summary>
      <div className={styles.referenceBody}>
        <p>{copy("rig-inventory-body")}</p>
        {statuses.map(status => {
          const items = manifest.items.filter(item => item.status === status);
          if (!items.length) return null;
          return <div className={styles.collection} key={status}>
            <h2>{copy(`rig-${status}-label`)} <span>{items.length}</span></h2>
            <div>{items.map(item => <details className={styles.record} data-supporting-disclosure key={item.id}>
              <summary><span><small>{item.brand}</small><strong>{item.model}</strong></span><span>{copy(`rig-${item.placement}-location`)}</span></summary>
              <div id={`gear-${item.id}`} className={styles.recordBody}>
                {item.legacyIds?.map(id => <span id={`gear-${id}`} key={id} aria-hidden="true" />)}
                <p>{copy(item.noteKey)}</p>
                <dl>
                  <dt>{copy("rig-status-label")}</dt><dd>{copy(`rig-${item.status}-label`)}</dd>
                  <dt>{copy("rig-source-label")}</dt><dd>{copy(`rig-${item.provenance}-label`)}</dd>
                  {item.loop ? <><dt>{copy("rig-loop-label")}</dt><dd>{item.loop}</dd></> : null}
                  {!item.modelConfirmed ? <><dt>{copy("rig-model-label")}</dt><dd>{item.catalogQuery}</dd></> : null}
                </dl>
                <div className={styles.referenceLinks}>
                  <Link replace prefetch={false} href={rigInspectHref(item.id, view, scene)}>{copy("rig-inspect-label")} ↑</Link>
                  {item.catalogUrl ? <a href={item.catalogUrl} rel="noreferrer">{copy("rig-catalog-label")} ↗</a> : null}
                </div>
              </div>
            </details>)}</div>
          </div>;
        })}
      </div>
    </details>
    <details className={styles.disclosure} data-supporting-disclosure>
      <summary id="wiring-title">{copy("rig-wiring-label")}</summary>
      <div className={`${styles.referenceBody} ${styles.wiring}`}>
        <section>
          <h2 id="signal-chain-title">{copy("rig-scene-signal-label")} · {copy(`rig-scene-${scene.scene}-label`)}</h2>
          <ol className={styles.wiringList}>{rig.audio.map(edge => <li key={edge.id} data-route={edge.id}>
            <strong>{name(edge.from)} → {name(edge.to)}</strong>
            <span>{edge.fromPort} → {edge.toPort}{edge.internal ? ` · ${copy("rig-scene-internal-label")}` : ""}</span>
          </li>)}</ol>
          <p>{copy(`rig-scene-${scene.scene}-body`)}</p>
          {scene.scene !== "home" ? <p>{copy("rig-usb-body")}</p> : null}
          {view.bank === 2 ? <p>{copy(scene.scene !== "home" ? "rig-scene-control-body" : "rig-scene-unused-control-body")}</p> : null}
          {scene.scene === "portable" ? <p>{copy("rig-scene-ep127-body")}</p> : null}
        </section>
        <section>
          <h2>{copy("rig-presets-label")}</h2>
          <p>{copy("rig-preset-body")} {copy(`rig-bank-${view.bank}-body`)}</p>
          <p>{copy("rig-chain-body")}</p>
          <ul className={styles.wiringList}>{loopItems(manifest.items).map(item => <li key={item.id}>
            <span>{copy("rig-loop-label")} {item.loop} · {copy(rig.active.has(item.loop!) ? "rig-active-label" : "rig-bypassed-label")}</span>
            <strong>{item.model}</strong>
          </li>)}</ul>
          {view.bank === 2 ? <>
            <h3>{copy("rig-command-label")}</h3>
            <ol className={styles.commandList} start={8}>{programs.op1Commands.map(command =>
              <li key={command.slot}>{copy(command.labelKey)} <small>CC {command.cc}</small></li>)}</ol>
            <p>{copy("rig-command-body")} {copy("rig-bank-change-body")}</p>
          </> : null}
        </section>
        <section>
          <h2 id="choices-title">{copy("rig-build-title")}</h2>
          <p>{copy("rig-plan-fit-body")}</p>
          <ol>{[1, 2, 3].map(n => <li key={n}>{copy(`rig-choice-${n}-body`)}</li>)}</ol>
          <h3>{copy("rig-power-title")}</h3><p>{copy("rig-power-body")}</p>
        </section>
      </div>
    </details>
    <details className={styles.disclosure} data-supporting-disclosure>
      <summary id="rig-downloads">{copy("rig-downloads-label")}</summary>
      <div className={styles.referenceBody}>
        <p>{copy("rig-source-note")} {copy("rig-private-body")}</p>
        <p>{copy("rig-equipboard-body")}</p>
        <div className={styles.referenceLinks}>
          <a href="/data/gear.v1.json" download>{copy("rig-json-label")} ↓</a>
          <a href="/data/equipboard-checklist.tsv" download>{copy("rig-checklist-label")} ↓</a>
          <a href="/data/equipboard-catalog-requests.md" download>{copy("rig-catalog-requests-label")} ↓</a>
          {manifest.profile.equipboardProfileUrl ? <a href={manifest.profile.equipboardProfileUrl} rel="noreferrer">{copy("rig-equipboard-link")} ↗</a> : null}
        </div>
      </div>
    </details>
  </div>;
}
