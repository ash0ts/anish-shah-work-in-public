import type { PreviewFixtureScenario } from "../connector-model";
import { routeWithPreviewFixture } from "./preview-fixture-navigation";
import { ROOM_OBJECTS } from "./room-registry";
import { RoomDirectoryLink } from "./RoomDirectoryLink";
import { RoomEntryControl } from "./RoomEntryControl";
import { RoomObjectGlyph } from "./RoomObjectGlyph";
import { RevealSimulationControl } from "./RevealSimulationControl";
import styles from "./RoomOverview.module.css";
import { SideProjectsLink } from "./SideProjectsLink";
import { ProjectLinks } from "./SideProjects";
import { SITE_COPY } from "@/lib/copy";

const entryMessages = {
  open: SITE_COPY.play["room-open-control"],
  retry: SITE_COPY.play["room-retry-control"],
  interrupted: SITE_COPY.play["room-interrupted-body"],
  failed: SITE_COPY.play["room-startup-failure-body"],
  opening: SITE_COPY.play["room-opening-status"],
  fallback: SITE_COPY.play["room-fallback-body"],
};
// Own the stylesheet in one place. Importing it in the client entry
// control too emits a second render-blocking copy of the overview CSS.
const entryClasses = { link: styles.entryLink, container: styles.entry, status: styles.entryStatus };

export function RoomOverview({
  fixture,
  rooftop,
  simulationEnabled = false,
  travelEnabled = false,
}: {
  fixture?: PreviewFixtureScenario;
  rooftop?: React.ReactNode;
  simulationEnabled?: boolean;
  travelEnabled?: boolean;
}) {
  const objects = travelEnabled
    ? ROOM_OBJECTS
    : ROOM_OBJECTS.filter(({ id }) => id !== "travel");
  return (
    <main
      className={`site-main ${styles.page}`}
      data-room-overview
      id="main"
    >
      <link rel="preload" as="image" type="image/avif" fetchPriority="high"
        media="(max-width: 767px)" href="/assets/play/my-room-2001-neutral-mobile.477fda87c60a.avif" />
      <link rel="preload" as="image" type="image/avif" fetchPriority="high"
        media="(min-width: 768px)" href="/assets/play/my-room-2001-neutral.d583267dba35.avif" />
      <header className={styles.intro}>
        <h1>{SITE_COPY.play["intro-title"]}</h1>
        <div>
          <RoomEntryControl href={routeWithPreviewFixture("/play", fixture)} messages={entryMessages} classes={entryClasses} />
          {simulationEnabled ? (
            <div className={styles.simulationIngress}>
              <RevealSimulationControl />
            </div>
          ) : null}
        </div>
      </header>

      <section
        className={styles.poster}
        data-room-static-stage
        aria-labelledby="room-directory-title"
      >
        <div className={styles.posterField} aria-hidden="true">
          <picture>
            <source
              media="(max-width: 767px)"
              srcSet="/assets/play/my-room-2001-neutral-mobile.477fda87c60a.avif"
              type="image/avif"
            />
            <source
              srcSet="/assets/play/my-room-2001-neutral.d583267dba35.avif"
              type="image/avif"
            />
            <source
              media="(max-width: 767px)"
              srcSet="/assets/play/my-room-2001-neutral-mobile.0a5eef76f92f.webp"
              type="image/webp"
            />
            <img
              alt=""
              decoding="async"
              fetchPriority="high"
              height="1000"
              loading="eager"
              sizes="(max-width: 767px) calc(100vw - 2rem), 60vw"
              src="/assets/play/my-room-2001-neutral.afcf7601a7f2.webp"
              width="1600"
            />
          </picture>
        </div>
        <nav className={styles.directory} aria-labelledby="room-directory-title">
          <header>
            <h2 id="room-directory-title">{SITE_COPY.play["directory-title"]}</h2>
          </header>
          <ol>
            {objects.map((object) => (
              <li key={object.id}>
                <RoomDirectoryLink id={object.id} href={routeWithPreviewFixture(object.route, fixture)}>
                  <RoomObjectGlyph id={object.id} className={styles.glyph} />
                  <span className={styles.cardLabels}><strong>{object.object}</strong><small>{object.label}</small></span>
                  <span className={styles.cardArrow} aria-hidden="true">→</span>
                </RoomDirectoryLink>
              </li>
            ))}
          </ol>

        </nav>
      </section>
      <section className={styles.projects}>
        <h2><SideProjectsLink className={styles.allProjects} /></h2>
        <ProjectLinks className={styles.projectLinks} />
      </section>
      {rooftop}
    </main>
  );
}
