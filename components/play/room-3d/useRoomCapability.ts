"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  detectRoomCapability,
  prepareRoomWebGL2Support,
  type RoomCapabilityReason,
  type RoomCapabilityResult,
  type RoomGraphicsVerdict,
} from "./room-capability";
import { afterRoomFirstPaint } from "./room-first-paint";

function staticCapability(reason: RoomCapabilityReason): RoomCapabilityResult {
  return { eligible: false, tier: "static", reasons: [reason] };
}

/** One preflight for the entry control and both scene variants. No renderer imports. */
export function useRoomCapability(active: boolean, probe: boolean) {
  const [result, setResult] = useState<RoomCapabilityResult | null>(null);
  const releaseProbe = useRef<(() => void) | null>(null);
  const releaseGraphicsProbe = useCallback(() => {
    releaseProbe.current?.();
    releaseProbe.current = null;
  }, []);

  useEffect(() => {
    if (!active) return;

    let request: AbortController | null = null;
    let verdict: Exclude<RoomGraphicsVerdict, "cancelled"> | null = null;
    const mediaQueries = [
      window.matchMedia("(pointer: fine)"),
      window.matchMedia("(prefers-reduced-motion: reduce)"),
      window.matchMedia("(forced-colors: active)"),
    ];
    const publish = (next: RoomCapabilityResult) => setResult((previous) =>
      previous?.eligible === next.eligible && previous.tier === next.tier &&
      previous.reasons.join() === next.reasons.join() ? previous : next,
    );
    const cancel = () => {
      request?.abort();
      request = null;
      releaseGraphicsProbe();
    };

    const update = () => {
      const policy = detectRoomCapability(true);
      if (!policy.eligible || !probe) {
        cancel();
        publish(policy.eligible ? staticCapability("not-probed") : policy);
        return;
      }
      if (verdict) {
        publish(verdict === "probe-failed" ? staticCapability("probe-failed") : detectRoomCapability(verdict === "supported"));
        return;
      }
      // A resize within an eligible viewport should use the in-flight result,
      // not restart probing. The final tier is read from the current viewport.
      if (request) return;
      const controller = new AbortController();
      request = controller;
      publish(staticCapability("checking"));
      void (async () => {
        await afterRoomFirstPaint(controller.signal);
        if (controller.signal.aborted) return;
        const support = await prepareRoomWebGL2Support(controller.signal);
        if (controller.signal.aborted || support.verdict === "cancelled") {
          support.release?.();
          return;
        }
        request = null;
        releaseProbe.current = support.release ?? null;
        verdict = support.verdict;
        update();
      })();
    };

    update();
    window.addEventListener("resize", update, { passive: true });
    document.addEventListener("visibilitychange", update);
    window.visualViewport?.addEventListener("resize", update, { passive: true });
    for (const query of mediaQueries) query.addEventListener("change", update);
    return () => {
      cancel();
      window.removeEventListener("resize", update);
      document.removeEventListener("visibilitychange", update);
      window.visualViewport?.removeEventListener("resize", update);
      for (const query of mediaQueries) query.removeEventListener("change", update);
    };
  }, [active, probe, releaseGraphicsProbe]);

  return { capability: active ? result : null, releaseGraphicsProbe };
}
