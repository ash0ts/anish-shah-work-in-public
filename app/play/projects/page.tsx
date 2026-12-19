import type { Metadata } from "next";
import { SITE_COPY } from "@/lib/copy";
import { studyCopy } from "@/lib/play-project-copy";
import { SKYLINE_ORDER, studyHref } from "@/lib/play-side-projects";
import { publicPageMetadata } from "@/lib/seo";
import { CuePrint } from "@/components/play/rooftops/Reabd";
import styles from "./Projects.module.css";

const copy = SITE_COPY.play;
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
        {SKYLINE_ORDER.map((study, index) => {
          const { title, tool } = studyCopy(study);
          return (
            <li key={study}>
              <a id={study} href={studyHref(study)}>
                <div className={styles.plate}>
                  {study === "three-keys" ? <CuePrint cover /> : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img loading="lazy" alt="" width={800} height={500} src={`/assets/play/projects/plates/${study}.jpg`} />
                  )}
                </div>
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
