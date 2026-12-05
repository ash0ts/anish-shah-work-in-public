import type {
  RoomObjectContract,
  RoomObjectId,
} from "./room-object-contract";

export { ROOM_OBJECT_IDS } from "./room-object-contract";
export type { RoomObjectId } from "./room-object-contract";

import type { RoomConnectorObjectId } from "./room-object-contract";
export type { RoomConnectorObjectId } from "./room-object-contract";

export type RoomProviderById = {
  readonly [Id in RoomConnectorObjectId]: Extract<
    RoomObjectContract,
    { id: Id }
  >["contentSource"]["provider"];
};

export type RoomProviderId = RoomProviderById[RoomConnectorObjectId];

export type RoomContentSourceById = {
  readonly [Id in RoomObjectId]: Extract<
    RoomObjectContract,
    { id: Id }
  >["contentSource"];
};

export type RoomContentSource =
  RoomContentSourceById[keyof RoomContentSourceById];

export type RoomRotation = {
  /** Polar rotation, in degrees. */
  x: number;
  /** Azimuth rotation, in degrees. */
  y: number;
};

export type RoomObjectDefinition<Id extends RoomObjectId = RoomObjectId> = {
  id: Id;
  slug: Id;
  route: Extract<RoomObjectContract, { id: Id }>["route"];
  label: string;
  roomLabel: string;
  contentSource: Extract<RoomObjectContract, { id: Id }>["contentSource"];
  object: string;
  screenEyebrow: string;
  title: string;
  description: string;
  approachPoseId: Extract<RoomObjectContract, { id: Id }>["approachPoseId"];
  meshRoot: Extract<RoomObjectContract, { id: Id }>["meshRoot"];
  matchCutSurface: Extract<RoomObjectContract, { id: Id }>["matchCutSurface"];
};

export type RoomObjectRegistry = {
  readonly [Id in RoomObjectId]: RoomObjectDefinition<Id>;
};

export type RoomFocusTargetRegistry = {
  readonly [Id in RoomObjectId]: `[data-room-object-link="${Id}"]`;
};

export type RoomTransitionPhase =
  | "idle"
  | "acknowledging"
  | "approaching"
  | "navigating"
  | "presenting"
  | "returning";

export type RoomFailureReason =
  | "room-probe-failed"
  | "room-startup-timeout"
  | "room-runtime-chunk-failed"
  | "room-runtime-failed"
  | "webgl-context-lost"
  | "pocket-performance-budget";

export type RoomExperienceState = {
  entered: boolean;
  selectedId: RoomObjectId | null;
  focusedId: RoomObjectId | null;
  lastObjectId: RoomObjectId | null;
  phase: RoomTransitionPhase;
  transitionEpoch: number;
  rotation: RoomRotation;
  zoom: number;
  fallbackReason: RoomFailureReason | null;
  startupSuppressed: boolean;
};

export type RoomExperienceAction =
  | { type: "enter" }
  | { type: "focus"; id: RoomObjectId | null }
  | { type: "select"; id: RoomObjectId }
  | { type: "phase"; phase: RoomTransitionPhase; epoch: number }
  | { type: "route"; id: RoomObjectId | null }
  | { type: "return" }
  | { type: "exit"; suppressStartup?: boolean }
  | { type: "reset-entry" }
  | { type: "rotate"; rotation: RoomRotation }
  | { type: "zoom"; zoom: number }
  | { type: "reset-view" }
  | { type: "fallback"; reason: RoomFailureReason };
