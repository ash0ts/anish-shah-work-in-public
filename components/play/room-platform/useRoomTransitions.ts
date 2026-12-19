"use client";

import { useCallback, useRef } from "react";
import { ROOM_APPROACH_DURATION_MS } from "./room-view";

/** The 3D camera owns all motion. Keep just one cancellable handoff per selection. */
export function useRoomTransitions() {
  const transitionEpoch = useRef(0);
  const frame = useRef<number | null>(null);

  const cancelApproach = useCallback(() => {
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
  }, []);

  const cancelTransition = useCallback(() => {
    transitionEpoch.current += 1;
    cancelApproach();
  }, [cancelApproach]);

  const afterApproach = useCallback((epoch: number, navigate: () => void) => {
    const deadline = performance.now() + ROOM_APPROACH_DURATION_MS;
    const check = (now: number) => {
      if (epoch !== transitionEpoch.current) return;
      if (now < deadline) {
        frame.current = requestAnimationFrame(check);
        return;
      }
      frame.current = null;
      navigate();
    };
    frame.current = requestAnimationFrame(check);
  }, []);

  return { transitionEpoch, cancelApproach, cancelTransition, afterApproach };
}
