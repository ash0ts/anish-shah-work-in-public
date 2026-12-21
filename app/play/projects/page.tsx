import type { Metadata } from "next";
import { SITE_COPY } from "@/lib/copy";
import { studyCopy } from "@/lib/play-project-copy";
import { projectIndexOrder } from "@/lib/play-project-order";
import { studyHref, type StudyId } from "@/lib/play-side-projects";
import { publicPageMetadata } from "@/lib/seo";
import { filmAsset, films } from "@/components/play/rooftops/Reabd.films";
import { Neighborhood, Highway } from "@/components/play/rooftops/FieldScenes";
import { Bottle } from "@/components/play/rooftops/FlowBlock";
import styles from "./Projects.module.css";

const copy = SITE_COPY.play;
const covers: Partial<Record<StudyId, string>> = {
  naviwatch: "/assets/play/projects/navi/01-run.png",
  "home-pi": "/assets/play/projects/house.svg",
  "pedal-partner": "/assets/play/projects/vex/angle-00.webp",
  "three-keys": filmAsset(films[0], "jpg"),
  sunrise: "/assets/play/projects/etch/balanced.webp",
  "psp-listings": "/assets/play/projects/psp.webp",
};
function Cover({ study }: { study: StudyId }) {
  if (study === "cedar-trace") return <Neighborhood cover />;
  if (study === "ridgeway") return <Highway cover />;
  if (study === "hero-hold") return (
    <svg viewBox="0 0 400 250">
      <path d="M0 203H400V250H0Z" fill="#d7bb94" />
      <Bottle angle={0} x={205} y={124} width={88} height={167} />
      <path d="M22 42V22H42M358 22H378V42M22 208V228H42M358 228H378V208" stroke="white" strokeWidth="2" fill="none" />
    </svg>
  );
  // eslint-disable-next-line @next/next/no-img-element
  return <img loading="lazy" alt="" width={800} height={500}
    src={covers[study] ?? `/assets/play/projects/plates/${study}.jpg`} />;
}

export const metadata: Metadata = publicPageMetadata({
  title: copy["projects-title"],
  description: copy["projects-description"],
  path: "/play/projects",
});

export default function ProjectsPage() {
  return (
    <main id="main" className={`site-main ${styles.page}`}>
      <header className={styles.header}>
        {/* A document navigation lets the room choose its own entry mode. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/play"><span aria-hidden="true">←</span> {copy["projects-back"]}</a>
        <h1>{copy["projects-title"]}</h1>
        <p>{copy["projects-intro"]}</p>
      </header>
      <ol className={styles.prints}>
        {projectIndexOrder().map((study, index) => {
          const { title, tool } = studyCopy(study);
          return (
            <li key={study}>
              <a id={study} href={studyHref(study)}>
                <div className={styles.plate} aria-hidden="true"><Cover study={study} /></div>
                <div className={styles.caption}>
                  <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                  <div><small>{tool}</small><h2>{title}</h2></div>
                  <span aria-hidden="true">↗</span>
                </div>
              </a>
            </li>
          );
        })}
      </ol>
    </main>
  );
}
