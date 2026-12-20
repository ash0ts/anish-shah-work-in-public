import { Fragment } from "react";
import { SITE_COPY } from "@/lib/copy";
import styles from "./PracticeTools.module.css";

const copy = SITE_COPY.play;
const screens = [
  ["face", "01-run"],
  ["today", "01-today"],
  ["week", "02-this-week"],
  ["cue", "03-speak-now"],
  ["answer", "04-interval-answer"],
] as const;

export function NaviWatch({ standalone = false } = {}) {
  const Heading = standalone ? "h1" : "h2";
  return (
    <div className={styles.trail}>
      <header>
        <Heading id="rooftop-title">{copy["side-project-naviwatch-name"]}</Heading>
        <p>{copy["projects-navi-intro"]}</p>
      </header>
      <fieldset className={styles.watch}>
        <legend>{copy["projects-navi-pick"]}</legend>
        {screens.map(([screen, asset], i) => (
          <Fragment key={screen}>
            <label htmlFor={"navi-" + screen}>
              <input id={"navi-" + screen} type="radio" name="watch-face" data-sky-value={screen}
                defaultChecked={i === 0} aria-describedby={"caption-" + screen} />
              <span aria-hidden="true">0{i + 1}</span>
              {copy[`projects-navi-${screen}`]}
            </label>
            <figure>
              {/* Preserve the field guide's 416px glass in its 600px case. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={"/assets/play/projects/navi/" + asset + ".png"} width="416" height="416"
                loading="lazy" alt={copy[`projects-navi-${screen}-alt`]} />
              <figcaption id={"caption-" + screen}>{copy[`projects-navi-${screen}-text`]}</figcaption>
            </figure>
          </Fragment>
        ))}
      </fieldset>
      <p className={styles.disclaimer}>{copy["projects-navi-sample"]}</p>
    </div>
  );
}

export function HomePi({ standalone = false } = {}) {
  const Heading = standalone ? "h1" : "h2";
  return (
    <div className={styles.house}>
      <header>
        <Heading id="rooftop-title">{copy["side-project-home-pi-name"]}</Heading>
        <p>{copy["projects-pi-intro"]}</p>
      </header>
      <div className={styles.illustration}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/play/projects/house.svg" loading="lazy" width="900" height="630" alt={copy["projects-pi-room"]} />
        <svg viewBox="0 0 900 630" aria-hidden="true">
          <path d="M93 91V128L274 236" fill="none" stroke="currentColor" strokeWidth="3" />
          <circle cx="274" cy="236" r="9" stroke="white" strokeWidth="2" fill="currentColor"/>
        </svg>
        <span className={styles.beacon}>{copy["projects-pi-computer"]}</span>
        <span className={styles.glow} aria-hidden="true" />
      </div>
      <div className={styles.handset}>
        <div className={styles.clock}><time>08:16</time><span aria-hidden="true" /></div>
        <strong>{copy["projects-pi-device"]}</strong>
        <div className={styles.lamp}>
          <input type="checkbox" id="pi-lamp" defaultChecked data-sky-value="lit" data-sky-off="dark" />
          <label htmlFor="pi-lamp">
            <span>{copy["projects-pi-check"]}</span>
            {copy["projects-pi-switch"]}
            <small aria-hidden="true">{copy["projects-pi-lit"]}</small>
            <small aria-hidden="true">{copy["projects-pi-dark"]}</small>
          </label>
        </div>
        <div className={styles.receiver}>
          <span>{copy["projects-pi-outside"]}</span>
          <b>{copy["projects-pi-inbox"]}</b>
          <div className={styles.arrivals} aria-hidden="true">
            {["08:00","08:05","08:10","08:15"].map(time => <time key={time}>{time}</time>)}
          </div>
          <p role="status"><span>{copy["projects-pi-okay"]}</span><span>{copy["projects-pi-alert"]}</span></p>
          <input type="checkbox" id="pi-missed" data-sky-value="1" data-sky-off="0" />
          <label htmlFor="pi-missed">{copy["projects-pi-missed"]}</label>
        </div>
      </div>
      <div className={styles.houseNotes}>
        <p>{copy["projects-pi-detail"]}</p>
        <p>{copy["projects-pi-reason"]}</p>
        <small>{copy["projects-pi-model"]}</small>
      </div>
    </div>
  );
}
