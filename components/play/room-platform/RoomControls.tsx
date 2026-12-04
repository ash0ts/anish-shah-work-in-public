"use client";

import { type MouseEvent, lazy, Suspense, useEffect, useLayoutEffect, useRef } from "react";
import { ExperienceAudioControl, useExperienceAudio } from "@/components/experience-audio/ExperienceAudioProvider";
import { SITE_COPY } from "@/lib/copy";
import { RoomObjectGlyph } from "./RoomObjectGlyph";
import { ROOM_OBJECTS } from "./room-registry";
import { useRoomExperience } from "./RoomExperienceProvider";
import type { RoomObjectId } from "./room-types";
import { ROOM_FIT_ZOOM, ROOM_ZOOM_STEPS, stepRoomZoom } from "./room-view";
import styles from "./RoomRuntime.module.css";

const LazyRevealSimulationControl = lazy(() =>
  import("./RevealSimulationControl").then((module) => ({ default: module.RevealSimulationControl })),
);
const copy = SITE_COPY.play;

export type RoomPanel = "objects" | "view" | null;
export type RoomDirection = "left" | "right" | "up" | "down";

export function RoomControls({ panel, onPanelChange, onTurn }: {
  panel: RoomPanel; onPanelChange(panel: RoomPanel): void; onTurn(direction: RoomDirection): void;
}) {
  const room = useRoomExperience();
  const { registerEmbeddedControl } = useExperienceAudio();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const restoreObject = useRef<RoomObjectId | null>(null);
  const zoomOut = room.zoom <= ROOM_FIT_ZOOM;
  const zoomIn = room.zoom >= ROOM_ZOOM_STEPS[3];

  // View owns sound even while it is closed; don't show the global shortcut.
  useEffect(() => registerEmbeddedControl(), [registerEmbeddedControl]);

  useLayoutEffect(() => {
    const node = dialog.current;
    if (!panel || !node) return;
    node.showModal();
    if (panel === "objects") {
      const id = restoreObject.current;
      const target = id ? node.querySelector<HTMLButtonElement>('[data-room-object-control="' + id + '"]') : null;
      (target ?? node.querySelector<HTMLButtonElement>("[data-room-object-control]"))?.focus({ preventScroll: false });
    }
    return () => { if (node.open) node.close(); };
  }, [panel]);

  const open = (event: MouseEvent<HTMLButtonElement>, next: Exclude<RoomPanel, null>) => {
    opener.current = event.currentTarget;
    restoreObject.current = room.lastObjectId ?? room.focusedId;
    onPanelChange(next);
  };
  const close = () => {
    dialog.current?.close();
    onPanelChange(null);
    opener.current?.focus({ preventScroll: true });
  };

  return <>
    <div className={styles.controls} role="group" aria-label={copy["room-toolbar-label"]} data-room-view-controls>
      <button className={styles.zoomButton} type="button" aria-label={copy["room-zoom-out"]}
        disabled={zoomOut} onClick={() => room.setZoom(stepRoomZoom(room.zoom, -1))}>−</button>
      <span className={styles.zoomValue} aria-live="off">{Math.round(room.zoom * 100)}%</span>
      <button className={styles.zoomButton} type="button" aria-label={copy["room-zoom-in"]}
        disabled={zoomIn} onClick={() => room.setZoom(stepRoomZoom(room.zoom, 1))}>+</button>
      <button type="button" onClick={room.resetView}>{copy["room-fit-control"]}</button>
      <button className={styles.objectsTrigger} type="button" aria-haspopup="dialog" aria-expanded={panel === "objects"}
        data-room-runtime-entry-focus onClick={(event) => open(event, "objects")}>{copy["room-objects-control"]}</button>
      <button type="button" aria-haspopup="dialog" aria-expanded={panel === "view"}
        onClick={(event) => open(event, "view")}>{copy["room-view-control"]}</button>
    </div>
    {panel ? <dialog
      ref={dialog}
      className={styles.panel}
      aria-labelledby="room-panel-heading"
      data-room-panel={panel}
      onCancel={(event) => { event.preventDefault(); close(); }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        close();
      }}
    >
      <header className={styles.panelHeading}>
        <h2 id="room-panel-heading">{copy[panel === "objects" ? "room-objects-control" : "room-view-control"]}</h2>
        <button type="button" onClick={close}>{copy["room-close-panel"]}</button>
      </header>
      {panel === "objects" ? <>
        <ol className={styles.objectCards} data-room-object-dock>
          {ROOM_OBJECTS.filter(({ id }) => room.enabledObjectIds.includes(id)).map((object) => (
            <li key={object.id}>
              <button type="button" data-room-object-control={object.id} data-room-object-link={object.id}
                data-focused={room.focusedId === object.id || undefined}
                aria-pressed={room.selectedId === object.id}
                onFocus={() => room.focusObject(object.id)}
                onClick={() => {
                  close();
                  room.selectObject(object.id);
                }}>
                <RoomObjectGlyph id={object.id} className={styles.glyph} />
                <span><strong>{object.object}</strong><small>{object.label}</small></span>
              </button>
            </li>
          ))}
        </ol>
        <button className={styles.directoryAction} type="button" onClick={() => { close(); room.exitRoom(); }}>
          {copy["room-use-list"]}
        </button>
      </> : <>
        <p className={styles.viewHint}>{copy["room-gesture-help"]}</p>
        <div className={styles.viewActions}>
          <button type="button" disabled={room.rotation.y <= -12} onClick={() => onTurn("left")}>{copy["room-turn-left"]}</button>
          <button type="button" disabled={room.rotation.y >= 12} onClick={() => onTurn("right")}>{copy["room-turn-right"]}</button>
          <button type="button" disabled={room.rotation.x <= -7} onClick={() => onTurn("up")}>{copy["room-tilt-up"]}</button>
          <button type="button" disabled={room.rotation.x >= 7} onClick={() => onTurn("down")}>{copy["room-tilt-down"]}</button>
        </div>
        <ExperienceAudioControl className={styles.audioControl} />
        {room.simulationEnabled ? <Suspense fallback={null}>
          <LazyRevealSimulationControl className={styles.simulationButton} />
        </Suspense> : null}
      </>}
    </dialog> : null}
  </>;
}
