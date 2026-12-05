import { loopItems, type selectRigView } from "./gear-model.ts";
import { RIG_OBJECT_BY_ID, type RigGuitarId, type RigObject } from "./rig-object-contract.ts";
import type { GearManifest, RigPrograms } from "../types/gear.ts";

export type RigView = ReturnType<typeof selectRigView>;
export type RigSceneState = { scene: "home" | "tape" | "portable"; guitar: RigGuitarId; inspect?: string };
export const sceneGuitars = { fgn: RIG_OBJECT_BY_ID.fgn.gearId, duo: RIG_OBJECT_BY_ID.duo.gearId } as const;
export const sceneModes = ["home", "tape", "portable"] as const;

export function selectRigScene(query: Record<string, string | string[] | undefined>, manifest?: GearManifest): RigSceneState {
  const requested = query.inspect;
  const inspect = typeof requested === "string" && /^[a-z0-9-]{1,64}$/u.test(requested)
    ? manifest?.items.find(item => item.id === requested || item.legacyIds?.includes(requested))?.id
    : undefined;
  return {
    scene: query.scene === "tape" || query.scene === "portable" ? query.scene : "home",
    guitar: query.guitar === "duo" ? "duo" : "fgn",
    ...(inspect ? { inspect } : {}),
  };
}

/** Keep scene, bank, deck and preset selections through every native navigation. */
export function rigHref(view: RigView, scene: RigSceneState, change: Partial<RigView & RigSceneState> = {}, anchor = "music-corner") {
  const v = { ...view, ...scene, ...change };
  const bank = v.bank === 2 ? 2 : 1;
  const preset = Math.min(v.preset, bank === 2 ? 7 : 14);
  const params = new URLSearchParams({ bank: String(bank), preset: String(preset), deck: v.deck, scene: v.scene, guitar: v.guitar });
  if (v.inspect) params.set("inspect", v.inspect);
  return `/play/rig?${params}#${anchor}`;
}

/** The visual scene and its ordinary links perform the same bounded action. */
export function rigObjectHref(object: RigObject, view: RigView, scene: RigSceneState) {
  if (object.action.kind === "select-guitar") {
    return rigHref(view, scene, { guitar: object.action.guitar, inspect: object.gearId }, "rig-readout");
  }
  if (object.action.kind === "inspect-board") {
    return rigHref(view, scene, { inspect: object.gearId }, object.action.anchor);
  }
  return rigInspectHref(object.gearId, view, scene);
}

export function rigInspectHref(id: string, view: RigView, scene: RigSceneState) {
  return rigHref(view, scene, { inspect: id }, "rig-readout");
}

/** Port-level facts are separate from the illustration's decorative geometry. */
export function sceneRoute(state: RigSceneState) {
  const guitar = sceneGuitars[state.guitar];
  if (state.scene === "home") return [
    { id: "guitar-board", from: guitar, to: "schmidt-sa550xdm", fromPort: "OUT", toPort: "A / NS-2 IN", internal: false },
    { id: "board-orange", from: "gigrig-g3s", to: "orange-crush-20rt", fromPort: "OUT 2 / B", toPort: "IN", internal: false },
  ];
  return [
    { id: "guitar-board", from: guitar, to: "schmidt-sa550xdm", fromPort: "OUT", toPort: "A / NS-2 IN", internal: false },
    { id: "board-opus", from: "gigrig-g3s", to: "two-notes-opus", fromPort: "OUT 1", toPort: "IN", internal: true },
    { id: "opus-op1", from: "two-notes-opus", to: "op1-field", fromPort: "PHONES / G", toPort: "LINE IN", internal: false },
    state.scene === "tape"
      ? { id: "op1-phones", from: "op1-field", to: "headphones", fromPort: "OUT", toPort: "3.5 mm TRS", internal: false }
      : { id: "op1-ep35", from: "op1-field", to: "te-ep35", fromPort: "OUT", toPort: "LINE IN / 3.5 mm TRS", internal: false },
  ];
}

/** Control is separate even when its destination is also on the audio path. */
export function sceneControls(state: RigSceneState, bank: number) {
  const controls = [];
  if (state.scene !== "home" && bank === 2) controls.push({
    id: "g3-op1-control", kind: "midi", from: "gigrig-g3s", to: "op1-field",
    fromPort: "MIDI OUT", toPort: "USB host", via: ["cme-h4midi-wc", "cme-c2midi-pro"],
  } as const);
  if (state.scene === "portable") controls.push({
    id: "ep127-control", kind: "wireless", from: "te-ep127", to: "te-ep35",
    fromPort: "Wireless", toPort: "Wireless", via: [],
  } as const);
  return controls;
}

export function rigWorkbench(manifest: GearManifest, programs: RigPrograms, view: RigView, scene: RigSceneState) {
  const items = new Map(manifest.items.map(item => [item.id, item]));
  const preset = programs.presets[view.preset - 1];
  const active = new Set(preset.loops);
  const audio = sceneRoute(scene);
  const controls = sceneControls(scene, view.bank);
  const guitar = items.get(sceneGuitars[scene.guitar])!;
  const board = items.get(RIG_OBJECT_BY_ID.board.gearId)!;
  // The readout groups the internal OPUS run under the board. Its ports and
  // intermediate devices remain available in inspection and wiring notes.
  const overview = [guitar.id, board.id, ...audio.slice(1).filter(edge => !edge.internal).map(edge => edge.to)];
  return {
    items, preset, audio, controls, overview, guitar, board,
    active, engaged: loopItems(manifest.items).filter(item => active.has(item.loop!)),
    selected: scene.inspect ? items.get(scene.inspect) : undefined,
    visibleDevices: manifest.items.filter(item => item.footprint &&
      (item.placement === view.deck || item.placement === "both")),
  };
}

export type RigWorkbench = ReturnType<typeof rigWorkbench>;
