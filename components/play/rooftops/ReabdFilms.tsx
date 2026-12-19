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

export function ReabdFilms() {
  const [film, select] = useState<Film>(films[0]);
  const screen = useRef<HTMLDivElement>(null);
  return (
    <section className={styles.films} id="screening" aria-label={copy["projects-keys-notes"]}>
      <div ref={screen} className={styles.screen}>
        <p id="film-warning">{copy["projects-reabd-warning"]}</p>
        <video key={film.slug} ref={attachPlayer} controls playsInline preload="none"
          aria-label={`${title(film)} · ${artist(film)}`} aria-describedby="film-warning"
          src={filmAsset(film, "mp4")} poster={filmAsset(film, "jpg")} />
        <div className={styles.credit}>
          <span>{copy["projects-reabd-credit"]}</span>
          <a href={filmAsset(film, "mp4")}>{copy["projects-reabd-direct"]} <span aria-hidden="true">↗</span></a>
        </div>
      </div>
      <ol aria-label={copy["projects-reabd-tracklist"]}>
        {films.map(item => (
          <li key={item.slug}>
            {/* Without hydration each link opens its full film directly. */}
            <a href={filmAsset(item, "mp4")} data-film={item.slug}
              aria-current={film === item ? "true" : undefined}
              onClick={event => {
                if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                event.preventDefault();
                select(item);
                requestAnimationFrame(() => {
                  screen.current?.querySelector("video")?.focus({ preventScroll: true });
                  screen.current?.scrollIntoView({ block: "nearest" });
                });
              }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img loading="lazy" width="80" height="45" src={filmAsset(item, "jpg")} alt="" />
              <span>
                <strong lang={item.key === 4 ? "ja" : undefined}>{title(item)}</strong>
                <small>{artist(item)}</small>
              </span>
              <time dateTime={`PT${item.seconds}S`}>{Math.floor(item.seconds / 60)}:{String(item.seconds % 60).padStart(2, "0")}</time>
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}
