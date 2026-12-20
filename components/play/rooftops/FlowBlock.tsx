import { type ReactNode, useId } from "react";
import { studyHref, type StudyId } from "@/lib/play-side-projects";
import { SITE_COPY } from "@/lib/copy";
import styles from "./Orbit.module.css";

const copy = SITE_COPY.play;

export function FlowFrame({ standalone, current, change, children }: {
  standalone: boolean;
  current: "orbit" | "hero-hold";
  change?: (id: StudyId) => void;
  children: ReactNode;
}) {
  const Heading = standalone ? "h1" : "h2";
  return (
    <div className={styles.console}>
      <header className={styles.slate}>
        <Heading id="rooftop-title">
          <svg aria-hidden="true" viewBox="0 0 28 18" width="28" height="18" fill="currentColor">
            <path d="M5 0H28L25 5H2ZM3 7H21L18 12H0ZM0 14H13L10 18H0Z" />
          </svg>
          {copy["projects-flow"]}
        </Heading>
        <p>{copy["projects-flow-intro"]}</p>
        <nav aria-label={copy["projects-flow"]}>
          {(["orbit", "hero-hold"] as const).map(id => (
            <a key={id} href={studyHref(id)} aria-current={id === current ? "page" : undefined}
              onClick={change ? event => {
                if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                if (id !== current) change(id);
              } : undefined}>
              {copy[id === "orbit" ? "projects-orbit-go-orbit" : "projects-orbit-go-hold"]}
            </a>
          ))}
        </nav>
      </header>
      {children}
    </div>
  );
}

// The drawing is illustrative. Orbit supplies the projected volume of a
// ceramic bottle while Hero hold supplies three separate storyboard boxes.
export function Bottle({ angle, x, y, width, height }: {
  angle: number; x: number; y: number; width: number; height: number;
}) {
  const id = useId();
  return (
    <g transform={`translate(${x} ${y}) scale(${width / 84} ${height / 160})`}>
      <defs>
        <linearGradient id={id + "glaze"}>
          <stop stopColor="#38685e" /><stop offset=".05" stopColor="#142a34" />
          <stop offset=".27" stopColor="#0a2932" /><stop offset=".51" stopColor="#0a4446" />
          <stop offset=".86" stopColor="#539784" /><stop offset=".97" stopColor="#a1cb9f" />
          <stop offset="1" stopColor="#4b6151" />
        </linearGradient>
        <linearGradient id={id + "paper"}>
          <stop stopColor="#d9bd91" /><stop offset=".44" stopColor="#fff1c8" />
          <stop offset=".9" stopColor="#ffedb8" /><stop offset="1" stopColor="#e9ce9f" />
        </linearGradient>
        <radialGradient id={id + "shade"}>
          <stop stopColor="#1d0813" stopOpacity=".85" /><stop offset="1" stopColor="#31100c" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="-65" cy="73" rx="115" ry="12" fill={`url(#${id}shade)`} />
      <ellipse cy="75" rx="60" ry="10" fill={`url(#${id}shade)`} />
      <path d="M-15-77H15V-54C15-40 42-43 42-16V71C42 83-42 83-42 71V-16C-42-43-15-40-15-54Z" fill={`url(#${id}glaze)`} />
      <ellipse cy="-77" rx="15" ry="2.5" fill="#10272e" stroke="#e5cc9a" strokeWidth="1.5" />
      <path d="M11-74V-55C11-36 36-44 36-15V59" stroke="#e6ffdb" strokeWidth="2.3" opacity=".55" fill="none" />
      <path d="M-39-21V60" stroke="#d1e2dc" opacity=".43" />
      <path d="M-39 68Q-4 77 39 68" stroke="#ffe0a8" opacity=".46" fill="none" />
      <g transform={`translate(${-42 * Math.sin(angle)} 17) scale(${Math.cos(angle)} 1)`}>
        <rect x="-22" y="-31" width="44" height="62" rx="1" fill={`url(#${id}paper)`} />
        <circle cy="-10" r="13" fill="#ea4b27" />
        <path d="M-22 9L-9-6L-5-2L0-8L9 2L14-3L22 4V20H-22Z" fill="#12464a" />
        <path d="M-22 7Q-8-2 2 4T22 4M-22 11Q-8 2 2 8T22 8M-22 15Q-8 6 2 12T22 12" stroke="#ffe0a1" fill="none" />
        <path d="M-13 25H13" stroke="#12464a" />
      </g>
    </g>
  );
}
