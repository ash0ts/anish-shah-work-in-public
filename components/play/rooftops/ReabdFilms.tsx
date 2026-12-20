"use client";

import { useRef, useState } from "react";
import { SITE_COPY } from "@/lib/copy";
import { filmAsset, films, type Film } from "./Reabd.films";
import styles from "./ReabdFilms.module.css";

const copy = SITE_COPY.play;
const title = (film: Film) => copy[`projects-song-${film.key}`];
const artist = (film: Film) => copy[`projects-reabd-artist-${film.key}`];

function attachPlayer(video: HTMLVideoElement | null) {
  // Kill the previous soundtrack on selection, dialog close or navigation.
  if (video) return () => video.pause();
}

export function ReabdFilms({ standalone, onChoice }: { standalone: boolean; onChoice?: (value: string) => void }) {
  const Heading = standalone ? "h1" : "h2";
  const [film, select] = useState<Film>(films[0]);
  const screen = useRef<HTMLDivElement>(null);
  return (
    <section className={styles.films} id="screening" aria-label={copy["projects-keys-notes"]} data-cut={film.slug}>
      <header className={styles.header}>
        <Heading id="rooftop-title">{copy["side-project-reabd-name"]}</Heading>
        <p>{copy["projects-keys-story"]}</p>
      </header>
      <div className={styles.theater}>
        <div ref={screen} className={styles.screen}>
          <p id="film-warning" className={styles.warning}>
            <svg aria-hidden="true" viewBox="0 0 20 18" width="17" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
              <path d="M10 1L1 17H19ZM10 6V11M10 13V15" />
            </svg>
            {copy["projects-reabd-warning"]}
          </p>
          <video key={film.slug} ref={attachPlayer} controls playsInline preload="none"
            aria-label={`${title(film)} · ${artist(film)}`} aria-describedby="film-warning"
            src={filmAsset(film, "mp4")} poster={filmAsset(film, "jpg")} />
          <div className={styles.scene} aria-live="polite" aria-atomic="true">
            <div>
              <strong lang={film.key === 4 ? "ja" : undefined}>{title(film)}</strong>
              <span>{artist(film)}</span>
            </div>
            <p>{copy[`projects-direction-${film.key}`]}</p>
          </div>
        </div>
        <ol aria-label={copy["projects-reabd-tracklist"]}>
          {films.map((item, index) => (
            <li key={item.slug}>
              {/* Without hydration each link opens its full film directly. */}
              <a href={filmAsset(item, "mp4")} data-film={item.slug}
                aria-current={film === item ? "true" : undefined}
                onClick={event => {
                  if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                  event.preventDefault();
                  select(item);
                  onChoice?.(String(index));
                  requestAnimationFrame(() => {
                    screen.current?.querySelector("video")?.focus({ preventScroll: true });
                    // Rapid keyboard selections can interrupt a smooth scroll,
                    // leaving the player and its warning above the viewport.
                    screen.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
                  });
                }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img loading="lazy" width="96" height="54" src={filmAsset(item, "jpg")} alt="" />
                <span>
                  <strong lang={item.key === 4 ? "ja" : undefined}>{title(item)}</strong>
                  <small>{artist(item)}</small>
                </span>
                <time dateTime={`PT${item.seconds}S`}>{Math.floor(item.seconds / 60)}:{String(item.seconds % 60).padStart(2, "0")}</time>
              </a>
            </li>
          ))}
        </ol>
      </div>
      <div className={styles.credit}>
        <span>{copy["projects-reabd-credit"]}</span>
        <a href={filmAsset(film, "mp4")}>{copy["projects-reabd-direct"]} <span aria-hidden="true">↗</span></a>
      </div>
    </section>
  );
}
