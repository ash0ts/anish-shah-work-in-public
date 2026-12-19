import type { SkySignal } from "../rooftops/sky-signal";
import { createContext, useContext, type RefObject } from "react";

export type RooftopSelection = number | "all" | null;

// The shell owns the selection. Continuous, demand-rendered motion stays out
// of React state and is shared by the sky, the screens and the pedalboard.
export type AfterDarkState = {
  levels: Float32Array;
  hand: RefObject<{ x: number; y: number; active: boolean }>;
  setHandActive: (active: boolean) => void;
  target: RooftopSelection;
  frequency: number;
  visited: readonly boolean[];
  cue: (SkySignal & { slot: number }) | null;
  tuned: () => void;
  mastHovered: boolean;
  hover: (index: number | null) => void;
  select: (index: number) => void;
};

export const AfterDarkContext = createContext<AfterDarkState | null>(null);
export function useAfterDark() {
  const value = useContext(AfterDarkContext);
  if (!value) throw new Error("Missing room lighting context");
  return value;
}
