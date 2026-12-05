import type { PreviewFixtureScenario } from "../connector-model";
import { routeWithPreviewFixture } from "./preview-fixture-navigation";
import { ROOM_OBJECTS } from "./room-registry";
import { RoomDirectoryLink } from "./RoomDirectoryLink";
import { RoomEntryControl } from "./RoomEntryControl";
import { RoomObjectGlyph } from "./RoomObjectGlyph";
import { SITE_COPY } from "@/lib/copy";

const entryMessages = {
  open: SITE_COPY.play["room-open-control"],
  retry: SITE_COPY.play["room-retry-control"],
  interrupted: SITE_COPY.play["room-interrupted-body"],
  failed: SITE_COPY.play["room-startup-failure-body"],
  opening: SITE_COPY.play["room-opening-status"],
  fallback: SITE_COPY.play["room-fallback-body"],
};
// The shared shell stylesheet includes these scoped names on first paint.
const entryClasses = {
  link: "room-overview__entry-link",
  container: "room-overview__entry",
  status: "room-overview__entry-status",
};

export async function RoomOverview({
  fixture,
  simulationEnabled = false,
  travelEnabled = false,
}: {
  fixture?: PreviewFixtureScenario;
  simulationEnabled?: boolean;
  travelEnabled?: boolean;
}) {
  const objects = travelEnabled
    ? ROOM_OBJECTS
    : ROOM_OBJECTS.filter(({ id }) => id !== "travel");
  // Vinext includes client-reference styles even when a statically imported
  // control renders conditionally. Load this boundary only in an enabled mode.
  const RevealSimulationControl = simulationEnabled
    ? (await import("./RevealSimulationControl")).RevealSimulationControl
    : null;
  return (
    <main
      className="site-main room-overview"
      data-room-overview
      id="main"
    >
      <link rel="preload" as="image" type="image/avif" fetchPriority="high"
        media="(max-width: 767px)" href="/assets/play/my-room-2001-neutral-mobile.cb7ee0619308.avif" />
      <link rel="preload" as="image" type="image/avif" fetchPriority="high"
        media="(min-width: 768px)" href="/assets/play/my-room-2001-neutral.4edcf2c380f5.avif" />
      <header className="room-overview__intro">
        <h1>{SITE_COPY.play["intro-title"]}</h1>
        <div>
          <RoomEntryControl href={routeWithPreviewFixture("/play", fixture)} messages={entryMessages} classes={entryClasses} />
          {RevealSimulationControl ? (
            <div className="room-overview__simulation">
              <RevealSimulationControl />
            </div>
          ) : null}
        </div>
      </header>

      <section
        className="room-overview__poster"
        data-room-static-stage
        aria-labelledby="room-directory-title"
      >
        <div className="room-overview__poster-field" aria-hidden="true">
          <picture>
            <source
              media="(max-width: 767px)"
              srcSet="/assets/play/my-room-2001-neutral-mobile.cb7ee0619308.avif"
              type="image/avif"
            />
            <source
              srcSet="/assets/play/my-room-2001-neutral.4edcf2c380f5.avif"
              type="image/avif"
            />
            <source
              media="(max-width: 767px)"
              srcSet="/assets/play/my-room-2001-neutral-mobile.e1cc0d1ad2de.webp"
              type="image/webp"
            />
            <img
              alt=""
              decoding="async"
              fetchPriority="high"
              height="1000"
              loading="eager"
              sizes="(max-width: 767px) calc(100vw - 2rem), 60vw"
              src="/assets/play/my-room-2001-neutral.30364e150078.webp"
              width="1600"
            />
          </picture>
        </div>
        <nav className="room-overview__directory" aria-labelledby="room-directory-title">
          <header>
            <h2 id="room-directory-title">{SITE_COPY.play["directory-title"]}</h2>
          </header>
          <ol>
            {objects.map((object) => (
              <li key={object.id}>
                <RoomDirectoryLink id={object.id} href={routeWithPreviewFixture(object.route, fixture)}>
                  <RoomObjectGlyph id={object.id} className="room-overview__glyph" />
                  <span className="room-overview__card-labels"><strong>{object.object}</strong><small>{object.label}</small></span>
                  <span className="room-overview__card-arrow" aria-hidden="true">→</span>
                </RoomDirectoryLink>
              </li>
            ))}
          </ol>

        </nav>
      </section>
    </main>
  );
}
