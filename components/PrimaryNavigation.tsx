"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useLayoutEffect,
  useRef,
} from "react";

type NavigationKey = "home" | "about" | "work" | "play";

type PrimaryNavigationItem = readonly [
  label: string,
  href: "/about" | "/work" | "/play",
];

type IndicatorMotion = {
  opacity: number;
  width: number;
  x: number;
};

function navigationKeyForPath(pathname: string): NavigationKey | null {
  if (pathname === "/") return "home";
  if (pathname === "/about") return "about";
  if (pathname === "/work" || pathname.startsWith("/work/")) return "work";
  if (
    pathname === "/play" ||
    pathname.startsWith("/play/") ||
    pathname === "/simulation" ||
    pathname.startsWith("/simulation/")
  ) {
    return "play";
  }
  return null;
}

export function PrimaryNavigation({
  homeLabel,
  cardLabel,
  items,
  styles,
}: {
  homeLabel: string;
  cardLabel: string;
  items: readonly PrimaryNavigationItem[];
  styles: Readonly<Record<string, string>>;
}) {
  const pathname = usePathname();
  const activeKey = navigationKeyForPath(pathname);
  const activeKeyRef = useRef(activeKey);
  const visualKeyRef = useRef(activeKey);
  const initializedRef = useRef(false);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const indicatorCoreRef = useRef<HTMLSpanElement>(null);
  const linkRefs = useRef<Partial<Record<NavigationKey, HTMLAnchorElement>>>({});
  const motionFrame = useRef<number | null>(null);
  const motionState = useRef<IndicatorMotion>({ opacity: 0, width: 0, x: 0 });
  const navigationRef = useRef<HTMLElement>(null);
  const optimisticResetRef = useRef<number | null>(null);

  const renderIndicator = useCallback(() => {
    const indicator = indicatorRef.current;
    if (!indicator) return;
    const { opacity, width, x } = motionState.current;
    indicator.style.opacity = String(opacity);
    indicator.style.transform = `translate3d(${x}px, 0, 0)`;
    indicator.style.width = `${width}px`;
  }, []);

  const positionIndicator = useCallback(
    (withMotion: boolean, keyOverride?: NavigationKey | null) => {
      const navigation = navigationRef.current;
      const indicator = indicatorRef.current;
      const key =
        keyOverride === undefined ? visualKeyRef.current : keyOverride;
      if (!navigation || !indicator) return;

      visualKeyRef.current = key;
      navigation.dataset.visualActive = key ?? "none";

      const target = key ? linkRefs.current[key] : null;
      const next: IndicatorMotion = target
        ? {
            opacity: 1,
            width: target.offsetWidth,
            x: target.offsetLeft,
          }
        : {
            ...motionState.current,
            opacity: 0,
          };
      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;

      if (motionFrame.current !== null) {
        window.cancelAnimationFrame(motionFrame.current);
        motionFrame.current = null;
      }

      if (!withMotion || reducedMotion) {
        Object.assign(motionState.current, next);
        renderIndicator();
        if (indicatorCoreRef.current) {
          indicatorCoreRef.current.style.transform = "scale(1)";
        }
        return;
      }

      // Keep the slide and squash on one clock. The header is on every
      // route, so its first paint shouldn't need an animation library.
      const from = motionState.current;
      const travel = Math.abs(next.x - from.x);
      const duration = Math.min(440, 260 + travel * 0.16);
      const start = performance.now();
      const core = indicatorCoreRef.current;
      const tick = (now: number) => {
        const t = Math.max(0, Math.min(1, (now - start) / duration));
        const slide = 1 - (1 - t) ** 4;
        motionState.current = {
          opacity: from.opacity + (next.opacity - from.opacity) * slide,
          width: from.width + (next.width - from.width) * slide,
          x: from.x + (next.x - from.x) * slide,
        };
        renderIndicator();
        if (core) {
          const phase = target ? 2 * Math.min(t, 1 - t) : 0;
          const stretch = phase < 0.5 ? 4 * phase ** 3 : 1 - 4 * (1 - phase) ** 3;
          core.style.transform = `scale(${1 + 0.14 * stretch}, ${1 - 0.12 * stretch})`;
        }
        motionFrame.current = t < 1 ? window.requestAnimationFrame(tick) : null;
      };
      motionFrame.current = window.requestAnimationFrame(tick);
    },
    [renderIndicator],
  );

  useLayoutEffect(() => {
    activeKeyRef.current = activeKey;
    visualKeyRef.current = activeKey;
    if (optimisticResetRef.current !== null) {
      window.clearTimeout(optimisticResetRef.current);
      optimisticResetRef.current = null;
    }
    const firstPosition = !initializedRef.current;
    positionIndicator(!firstPosition);
    initializedRef.current = true;
    navigationRef.current?.setAttribute("data-enhanced", "true");
  }, [activeKey, positionIndicator]);

  useLayoutEffect(() => {
    const navigation = navigationRef.current;
    if (!navigation) return;

    let frame = 0;
    const snapToLayout = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => positionIndicator(false));
    };
    const observer = new ResizeObserver(snapToLayout);
    observer.observe(navigation);
    for (const link of Object.values(linkRefs.current)) {
      if (link) observer.observe(link);
    }
    window.addEventListener("resize", snapToLayout, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", snapToLayout);
      window.cancelAnimationFrame(frame);
      if (optimisticResetRef.current !== null) {
        window.clearTimeout(optimisticResetRef.current);
      }
      if (motionFrame.current !== null) window.cancelAnimationFrame(motionFrame.current);
    };
  }, [positionIndicator]);

  return (
    <nav
      className={styles.navigation}
      aria-label="Primary navigation"
      data-active-key={activeKey ?? "none"}
      data-primary-navigation
      ref={navigationRef}
    >
      <span
        aria-hidden="true"
        className={styles.navigationIndicator}
        data-primary-navigation-indicator
        ref={indicatorRef}
      >
        <span ref={indicatorCoreRef} />
      </span>
      <span className={styles.identity}>
        <Link
          aria-current={activeKey === "home" ? "page" : undefined}
          aria-label={`${homeLabel}, home`}
          className={styles.wordmark}
          data-navigation-key="home"
          href="/"
          onNavigate={() => {
            if (activeKey === "home") return;
            if (optimisticResetRef.current !== null) {
              window.clearTimeout(optimisticResetRef.current);
            }
            positionIndicator(true, "home");
            optimisticResetRef.current = window.setTimeout(() => {
              optimisticResetRef.current = null;
              visualKeyRef.current = activeKeyRef.current;
              positionIndicator(true);
            }, 4_000);
          }}
          prefetch={false}
          ref={(node) => {
            if (node) linkRefs.current.home = node;
            else delete linkRefs.current.home;
          }}
        >
          {homeLabel}
        </Link>
        <Link className={styles.cardLink} href="/card" prefetch={false}
          aria-current={pathname === "/card" ? "page" : undefined}
          aria-label={cardLabel} title={cardLabel}>
          <svg viewBox="0 0 20 20" aria-hidden="true" width="19" height="19" fill="currentColor">
            <path fillRule="evenodd" d="M1 1h8v8H1zM3 3v4h4V3zm8-2h8v8h-8zm2 2v4h4V3zM1 11h8v8H1zm2 2v4h4v-4z" />
            <path d="M4 4h2v2H4zm10 0h2v2h-2zM4 14h2v2H4zm7-3h3v3h-3zm5 0h3v2h-3zm-2 3h2v2h-2zm-3 2h2v3h-2zm5 0h3v3h-3z" />
          </svg>
          <span>{cardLabel}</span>
        </Link>
      </span>
      <span className={styles.navigationDestinations}>
        {items.map(([label, href]) => {
          const key = href.slice(1) as Exclude<NavigationKey, "home">;
          const current = activeKey === key;
          return (
            <Link
              aria-current={current ? "page" : undefined}
              data-navigation-key={key}
              href={href}
              key={href}
              onNavigate={() => {
                if (current) return;
                if (optimisticResetRef.current !== null) {
                  window.clearTimeout(optimisticResetRef.current);
                }
                positionIndicator(true, key);
                optimisticResetRef.current = window.setTimeout(() => {
                  optimisticResetRef.current = null;
                  visualKeyRef.current = activeKeyRef.current;
                  positionIndicator(true);
                }, 4_000);
              }}
              prefetch={false}
              ref={(node) => {
                if (node) linkRefs.current[key] = node;
                else delete linkRefs.current[key];
              }}
            >
              {label}
            </Link>
          );
        })}
      </span>
    </nav>
  );
}
