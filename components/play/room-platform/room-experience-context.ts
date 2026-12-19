import { createContext } from "react";
import type { RoomCapabilityResult } from "../room-3d/room-capability";
import type { RoomExperienceState, RoomFailureReason, RoomObjectId, RoomRotation } from "./room-types";

// Keep this module independent of the deck and runtime. A hot update can
// refresh the provider before its consumers, which must share one context.
export type RoomExperienceContextValue = RoomExperienceState & {
  cancelRoomStartup(): void;
  exitRoom(): void;
  focusObject(id: RoomObjectId | null): void;
  resetView(): void;
  retryRoomAssets(href: string, includePending: boolean): boolean;
  returnToRoom(): void;
  rotate(rotation: RoomRotation): void;
  setZoom(zoom: number): void;
  setFallback(runtimeId: number, reason: RoomFailureReason): void;
  selectObject(id: RoomObjectId): void;
  notifyRuntimeMounted(runtimeId: number, ready: boolean): void;
  capability: RoomCapabilityResult | null;
  entry: { opening: boolean; offerOpen: boolean; offerRetry: boolean; measurementFallback: boolean };
  objectRouteActive: boolean;
  enabledObjectIds: readonly RoomObjectId[];
  simulationEnabled: boolean;
  statusMessage: string;
};

export const RoomExperienceContext = createContext<RoomExperienceContextValue | null>(
  null,
);
