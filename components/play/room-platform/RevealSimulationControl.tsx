"use client";

import { animate, type JSAnimation } from "animejs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type KeyboardEvent,
  type MouseEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useExperienceAudio } from "@/components/experience-audio/ExperienceAudioProvider";
import { SITE_COPY } from "@/lib/copy";
import revealStyles from "./simulation-reveal.css?inline";

export function RevealSimulationControl({
  className,
}: {
  className?: string;
}) {
  const router = useRouter();
  const { playCue } = useExperienceAudio();
  const [transitioning, setTransitioning] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const animations = useRef<JSAnimation[]>([]);
  const completionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const invokingControl = useRef<HTMLAnchorElement>(null);
  const cancelControl = useRef<HTMLButtonElement>(null);
  const navigationStarted = useRef(false);

  const stopTransition = useCallback(() => {
    for (const animation of animations.current) animation.revert();
    animations.current = [];
    if (completionTimer.current) clearTimeout(completionTimer.current);
    completionTimer.current = null;
  }, []);

  useEffect(() => stopTransition, [stopTransition]);

  useLayoutEffect(() => {
    if (!transitioning) return;
    const obscured = document.querySelectorAll<HTMLElement>(
      "[data-room-overview], [data-room-runtime], body > .skip-link, body > header, body > .site-frame > footer",
    );
    const previousAttributes = [...obscured].map((element) => ({
      element,
      inert: element.hasAttribute("inert"),
      ariaHidden: element.getAttribute("aria-hidden"),
    }));
    const previousOverflow = document.documentElement.style.overflow;
    for (const element of obscured) {
      element.setAttribute("inert", "");
      element.setAttribute("aria-hidden", "true");
    }
    document.documentElement.style.overflow = "hidden";
    cancelControl.current?.focus({ preventScroll: true });
    return () => {
      document.documentElement.style.overflow = previousOverflow;
      for (const { element, inert, ariaHidden } of previousAttributes) {
        if (inert) element.setAttribute("inert", "");
        else element.removeAttribute("inert");
        if (ariaHidden === null) element.removeAttribute("aria-hidden");
        else element.setAttribute("aria-hidden", ariaHidden);
      }
    };
  }, [transitioning]);

  const cancel = useCallback(() => {
    if (!transitioning || navigationStarted.current) return;
    stopTransition();
    setTransitioning(false);
    requestAnimationFrame(() => {
      invokingControl.current?.focus({ preventScroll: true });
    });
  }, [stopTransition, transitioning]);

  const navigate = useCallback(() => {
    if (navigationStarted.current) return;
    navigationStarted.current = true;
    router.push("/simulation", { scroll: false });
  }, [router]);

  const reveal = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      transitioning
    ) {
      return;
    }
    event.preventDefault();
    navigationStarted.current = false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReducedMotion(reduced);
    setTransitioning(true);
    playCue("simulation-reveal");
    router.prefetch("/simulation");
  };

  useEffect(() => {
    if (!transitioning) return;
    // Start only after React has committed the portal. Scheduling from the
    // click can race that commit and mistake a pending overlay for failure.
    const frame = requestAnimationFrame(() => {
      if (reducedMotion) {
        completionTimer.current = setTimeout(navigate, 180);
        return;
      }
      const surface = document.querySelector<HTMLElement>(
        "[data-room-runtime] [data-room-stage-shell], [data-room-static-stage]",
      );
      const overlay = document.querySelector<HTMLElement>(
        "[data-simulation-reveal-overlay]",
      );
      const robot = document.querySelector<HTMLElement>(
        "[data-simulation-robot]",
      );
      const wafer = document.querySelector<HTMLElement>(
        "[data-simulation-memory-wafer]",
      );
      if (!surface || !overlay || !robot || !wafer) {
        navigate();
        return;
      }
      animations.current = [
        animate(overlay, {
          opacity: [0, 1],
          duration: 180,
          ease: "out(3)",
        }),
        animate(robot, {
          scale: [0.72, 1],
          translateY: [36, 0],
          duration: 440,
          ease: "out(4)",
        }),
        animate(surface, {
          scaleX: [1, 0.76, 0.18],
          scaleY: [1, 1.08, 0.045],
          rotate: [0, -2, 7],
          translateY: [0, -12, 42],
          opacity: [1, 0.96, 0],
          duration: 760,
          ease: "inOut(4)",
        }),
        animate(wafer, {
          opacity: [0, 1, 1, 0],
          scale: [0.2, 1.08, 0.72, 0.12],
          translateX: [-90, -22, 48, 112],
          duration: 880,
          ease: "inOut(3)",
        }),
      ];
      completionTimer.current = setTimeout(navigate, 940);
    });
    return () => {
      cancelAnimationFrame(frame);
      stopTransition();
    };
  }, [navigate, reducedMotion, stopTransition, transitioning]);

  const containFocus = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      cancel();
      return;
    }
    if (event.key !== "Tab") return;
    event.preventDefault();
    cancelControl.current?.focus({ preventScroll: true });
  };

  return (
    <>
      <Link
        aria-disabled={transitioning || undefined}
        className={className}
        data-reveal-simulation
        href="/simulation"
        onClick={reveal}
        prefetch={false}
        ref={invokingControl}
      >
        {SITE_COPY.simulation["ingress-cta"]}
      </Link>
      {transitioning && typeof document !== "undefined"
        ? createPortal(
            <section
              aria-label="Revealing the Anish simulation"
              aria-modal="true"
              className="sim-reveal"
              data-reduced-motion={reducedMotion || undefined}
              data-simulation-reveal-overlay
              onKeyDown={containFocus}
              role="dialog"
            >
              {/* Only the opened portal needs these trusted build-time styles. */}
              <style>{revealStyles}</style>
              <div aria-hidden="true" className="sim-reveal__field">
                <div className="sim-reveal__wafer" data-simulation-memory-wafer>
                  <i />
                  <i />
                  <i />
                  <i />
                  <span>ROOM / MEMORY</span>
                </div>
                <div className="sim-reveal__robot" data-simulation-robot>
                  <i className="sim-reveal__antenna" />
                  <div className="sim-reveal__head">
                    <i />
                    <i />
                    <span />
                  </div>
                  <div className="sim-reveal__body">
                    <b>ME</b>
                    <span>SIM</span>
                  </div>
                </div>
              </div>
              <div className="sim-reveal__copy">
                <p>{SITE_COPY.simulation["transition-eyebrow"]}</p>
                <h2>{SITE_COPY.simulation["transition-title"]}</h2>
                <span role="status">
                  {SITE_COPY.simulation["transition-summary"]}
                </span>
                <button onClick={cancel} ref={cancelControl} type="button">
                  {SITE_COPY.simulation["transition-cancel-cta"]}
                </button>
              </div>
            </section>,
            document.body,
          )
        : null}
    </>
  );
}
