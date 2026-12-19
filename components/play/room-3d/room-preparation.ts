import { createContext, useContext, useLayoutEffect } from "react";

// Desktop draws immediately. Pocket can share its existing poster interval
// across the rig, interior and skyline, without running all three per frame.
export type RoomPreparation = Set<Generator<void, void>>;
export const PocketPreparation = createContext<RoomPreparation | null>(null);
const PREPARATION_BUDGET_MS = 3;

export function usePocketPreparation(work: Generator<void, void>) {
  const pending = useContext(PocketPreparation);
  useLayoutEffect(() => {
    if (!pending) return;
    pending.add(work);
    return () => { pending.delete(work); };
  }, [pending, work]);
  return pending !== null;
}

export function prepareRoomFrame(pending: RoomPreparation) {
  if (!pending.size) return false;
  const start = performance.now();
  // Always make progress, even when one piece takes the whole frame budget.
  for (const work of pending) {
    while (!work.next().done) {
      if (performance.now() - start >= PREPARATION_BUDGET_MS) return true;
    }
    pending.delete(work);
    if (performance.now() - start >= PREPARATION_BUDGET_MS) break;
  }
  return true;
}
