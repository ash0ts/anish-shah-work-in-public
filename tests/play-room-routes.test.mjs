import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const { ROOM_APPROACH_DURATION_MS } = await import("../components/play/room-platform/room-view.ts");
const { isPlayPath } = await import("../worker/security-headers.ts");
const {
  collectionQueryFrom,
  collectionQueryFromGallery,
  discogsQueryFrom,
  discogsQueryFromGallery,
} = await import("../lib/server/play-query.ts");
const {
  INITIAL_ROOM_STATE,
  roomExperienceReducer,
} = await import("../components/play/room-platform/room-reducer.ts");
const {
  ROOM_OBJECT_CONTRACT,
  ROOM_OBJECT_IDS,
  ROOM_OBJECT_ROUTES,
  isRoomObjectId,
  roomObjectContract,
} = await import(
  "../components/play/room-platform/room-object-contract.ts"
);
const { updatedDateLabel } = await import(
  "../components/play/updated-date-label.ts"
);

const source = async (path) =>
  readFile(new URL(`../${path}`, import.meta.url), "utf8");

const relativeLuminance = (hex) => {
  const channels = hex
    .slice(1)
    .match(/../g)
    .map((value) => Number.parseInt(value, 16) / 255)
    .map((value) =>
      value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
    );
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
};

const contrastRatio = (foreground, background) => {
  const values = [relativeLuminance(foreground), relativeLuminance(background)];
  return (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
};

test("Play screens share one deterministic updated-date formatter", () => {
  assert.equal(updatedDateLabel("2026-08-04T12:00:00.000Z"), "Updated Aug 4, 2026");
  assert.equal(updatedDateLabel("not-a-date"), "Sync date unavailable");
  assert.equal(
    updatedDateLabel("not-a-date", "Publish date unavailable"),
    "Publish date unavailable",
  );
});

const roomRegistryKeys = (text, name) => {
  const match = text.match(
    new RegExp(
      `${name}\\s*=\\s*\\{([\\s\\S]*?)\\n\\}(?: as const)? satisfies`,
    ),
  );
  assert.ok(match, `Expected a satisfies-checked literal ${name} registry`);
  return [...match[1].matchAll(/^  (watch|read|listen|collect|play|move|travel|rig):/gm)].map(
    ([, id]) => id,
  );
};

test("the dependency-free room contract closes eight routes and content sources", async () => {
  const [contract, registry] = await Promise.all([
    source("components/play/room-platform/room-object-contract.ts"),
    source("components/play/room-platform/room-registry.ts"),
  ]);
  const expectedIds = ["watch", "read", "listen", "collect", "play", "move", "travel", "rig"];
  assert.deepEqual(ROOM_OBJECT_IDS, expectedIds);
  assert.deepEqual(
    ROOM_OBJECT_ROUTES,
    expectedIds.map((id) => `/play/${id}`),
  );
  assert.equal(new Set(ROOM_OBJECT_CONTRACT.map(({ focusTarget }) => focusTarget)).size, ROOM_OBJECT_IDS.length);
  assert.equal(new Set(ROOM_OBJECT_CONTRACT.map(({ smokeTest }) => smokeTest)).size, ROOM_OBJECT_IDS.length);
  for (const [id, provider] of [
    ["watch", "myanimelist"],
    ["read", "hardcover"],
    ["listen", "spotify"],
    ["collect", "discogs"],
    ["play", "steam"],
    ["move", "strava"],
  ]) {
    const object = roomObjectContract(id);
    assert.equal(object.contentSource.kind, "connector");
    assert.equal(object.contentSource.provider, provider);
    assert.equal(object.meshRoot, `OBJ__${id}`);
  }
  assert.deepEqual(roomObjectContract("travel").contentSource, { kind: "travel-log" });
  assert.equal(isRoomObjectId("travel"), true);
  assert.deepEqual(roomObjectContract("rig").contentSource, { kind: "gear-collection" });
  assert.equal(isRoomObjectId("unknown"), false);
  assert.equal(roomObjectContract("unknown"), null);
  assert.doesNotMatch(contract, /roomLabel:|label:/);
  assert.match(registry, /ROOM_OBJECT_CONTRACT\.map/);
  assert.match(registry, /ROOM_OBJECT_PRESENTATION_BY_ID/);
  assert.match(registry, /ROOM_OBJECT_CONTRACT\.map\(\(\{ id, focusTarget \}\)/);
  assert.match(registry, /as RoomFocusTargetRegistry/);
  assert.match(registry, /Record<RoomObjectId, RoomObjectDefinition>/);
  assert.match(registry, /return isRoomObjectId\(value\) \? ROOM_OBJECT_BY_ID\[value\] : null/);
});

test("room registries derive eight objects while connector dispatch excludes local collections", async () => {
  const [registry, screens, foundation, route, travelRoute] = await Promise.all([
    source("components/play/room-platform/room-registry.ts"),
    source("components/play/room-platform/room-screen-registry.ts"),
    source("lib/server/play-screen-foundation.ts"),
    source("app/play/[objectSlug]/page.tsx"),
    source("app/play/travel/page.tsx"),
  ]);
  const expected = ["watch", "read", "listen", "collect", "play", "move", "travel", "rig"];
  assert.deepEqual(roomRegistryKeys(screens, "ROOM_SCREEN_LOADERS"), expected);
  assert.deepEqual(
    roomRegistryKeys(route, "ROOM_ROUTE_FOUNDATIONS"),
    expected.filter((id) => roomObjectContract(id).contentSource.kind === "connector"),
  );
  assert.deepEqual(
    roomRegistryKeys(foundation, "ROOM_PROVIDER_ADAPTERS"),
    expected.filter((id) => roomObjectContract(id).contentSource.kind === "connector"),
    "ROOM_PROVIDER_ADAPTERS",
  );
  assert.match(registry, /ROOM_OBJECT_CONTRACT\.map\(\(structural\)/);
  assert.match(registry, /ROOM_OBJECT_CONTRACT\.map\(\(\{ id, focusTarget \}\)/);
  assert.match(travelRoute, /ROOM_SCREEN_LOADERS\.travel\(\)/);
});

test("the room reducer clamps rotation and preserves failures", async () => {
  const reducer = await source("components/play/room-platform/room-reducer.ts");
  assert.match(reducer, /Math\.max\(-7, Math\.min\(7, rotation\.x\)\)/);
  assert.match(reducer, /Math\.max\(-12, Math\.min\(12, rotation\.y\)\)/);
  assert.match(reducer, /entered: true, phase: "idle"/);
  assert.match(reducer, /phase: action\.id \? "presenting" : "idle"/);
  assert.match(reducer, /action\.type === "reset-view"/);
  assert.match(reducer, /if \(state\.fallbackReason\) return state/);
  assert.match(reducer, /fallbackReason: state\.fallbackReason/);
});

test("the latest approach owns navigation and leaves the saved camera intact on return", () => {
  const initial = {
    ...INITIAL_ROOM_STATE,
    entered: true,
    rotation: { x: 4.25, y: -5.7 },
    zoom: 1.4,
  };
  const first = roomExperienceReducer(initial, { type: "select", id: "watch", epoch: 4 });
  assert.equal(first.phase, "approaching");
  assert.equal(first.selectedId, "watch");
  const latest = roomExperienceReducer(first, { type: "select", id: "travel", epoch: 5 });
  assert.equal(roomExperienceReducer(latest, { type: "navigate", epoch: 4 }), latest);
  const waiting = roomExperienceReducer(latest, { type: "navigate", epoch: 5 });
  assert.equal(waiting.phase, "navigating");
  assert.equal(waiting.selectedId, "travel");
  assert.equal(waiting.entered, true);
  const destination = roomExperienceReducer(waiting, { type: "route", id: "travel" });
  assert.equal(destination.phase, "presenting");
  assert.equal(roomExperienceReducer(destination, { type: "navigate", epoch: 5 }), destination);
  const back = roomExperienceReducer(destination, { type: "return" });
  assert.equal(back.selectedId, null);
  assert.equal(back.phase, "returning");
  assert.equal(roomExperienceReducer(back, { type: "navigate", epoch: 5 }), back);
  for (const from of [back, destination]) {
    const overview = roomExperienceReducer(from, { type: "route", id: null });
    assert.equal(overview.phase, "idle");
    assert.equal(overview.lastObjectId, "travel");
    assert.equal(overview.focusedId, "travel");
    assert.deepEqual(overview.rotation, initial.rotation);
    assert.equal(overview.zoom, initial.zoom);
  }
});

test("room hover and rotation actions are idempotent", () => {
  const focused = roomExperienceReducer(INITIAL_ROOM_STATE, {
    type: "focus",
    id: "watch",
  });
  assert.equal(
    roomExperienceReducer(focused, { type: "focus", id: "watch" }),
    focused,
  );

  const rotated = roomExperienceReducer(INITIAL_ROOM_STATE, {
    type: "rotate",
    rotation: { x: 4, y: -4 },
  });
  assert.equal(
    roomExperienceReducer(rotated, {
      type: "rotate",
      rotation: { x: 4, y: -4 },
    }),
    rotated,
  );
  assert.equal(
    roomExperienceReducer(INITIAL_ROOM_STATE, { type: "reset-view" }),
    INITIAL_ROOM_STATE,
  );
});

test("room transitions are cancellable, phased, and restore semantic focus", async () => {
  const [
    provider,
    runtime,
    controls,
    entry,
    readiness,
    roomQuality,
    roomReview,
    screens,
  ] = await Promise.all([
    Promise.all(["RoomExperienceProvider.tsx", "room-history.ts", "useRoomFocus.ts", "useRoomTransitions.ts"].map(file => source(`components/play/room-platform/${file}`))).then(parts => parts.join("\n")),
    source("components/play/room-platform/RoomRuntime.tsx"),
    source("components/play/room-platform/RoomControls.tsx"),
    source("components/play/room-platform/RoomEntryControl.tsx"),
    source("tests/browser/helpers/room-readiness.mjs"),
    source("tests/browser/room-quality.spec.mjs"),
    source("tests/browser/room-review.spec.mjs"),
    Promise.all(
      [
        "WatchRoomScreen.tsx",
        "ReadRoomScreen.tsx",
        "ListenRoomScreen.tsx",
        "CollectRoomScreen.tsx",
        "PlayRoomScreen.tsx",
        "MoveRoomScreen.tsx",
        "TravelRoomScreen.tsx",
      ].map((name) => source(`components/play/room-screens/${name}`)),
    ),
  ]);
  assert.equal(ROOM_APPROACH_DURATION_MS, 280);
  assert.doesNotMatch(provider, /animejs|setTimeout\(|opacity:|scale:/);
  assert.match(provider, /cancelAnimationFrame\(frame\.current\)/);
  assert.match(provider, /performance\.now\(\) \+ ROOM_APPROACH_DURATION_MS/);
  assert.match(provider, /epoch !== transitionEpoch\.current/);
  assert.match(provider, /prefers-reduced-motion: reduce/);
  assert.match(provider, /afterApproach\(epoch, navigate\)/);
  assert.match(provider, /routeId !== null && !supersededRoute/);
  assert.doesNotMatch(provider, /sessionRoomFailure/);
  assert.match(provider, /activeRuntimeId\.current === id\) failRoom\(reason\)/);
  assert.match(provider, /pendingFocus\.current \?\? lastInvoker\.current/);
  assert.match(provider, /data-room-object-link/);
  assert.match(provider, /pendingRoomNavigation\.current = id/);
  assert.match(provider, /activeObjectRouteOrigin\.current === "room"/);
  assert.match(
    provider,
    /priorRouteObject === activeRouteObject &&[\s\S]*activeObjectRouteOrigin\.current === "room"/,
  );
  assert.ok(
    provider.includes(
      'if (/^\\/play\\/travel\\/trips\\/[^/]+\\/?$/.test(pathname))',
    ),
  );
  assert.match(provider, /if \(returnWithBrowserHistory\) router\.back\(\)/);
  assert.match(provider, /else \{[\s\S]*routeWithPreviewFixture\([\s\S]*"\/play"/);
  assert.match(provider, /previewFixtureFromSearch\(window\.location\.search\)/);
  assert.match(provider, /notifyRuntimeMounted/);
  assert.match(provider, /const focusObject = useCallback/);
  assert.match(provider, /const resetView = useCallback/);
  assert.match(provider, /const rotate = useCallback/);
  assert.doesNotMatch(provider, /focusObject: \(id\) => dispatch/);
  assert.match(provider, /Opened \$\{object\.label\}: \$\{object\.title\}\./);
  assert.ok(
    provider.includes(
      "announce(`Opening the ${object.object.toLowerCase()}: ${object.label}.`);",
    ),
  );
  assert.ok(
    !provider.includes(
      "announce(`Opening ${object.label} in the ${object.object.toLowerCase()}.`);",
    ),
  );
  assert.match(provider, /Returned to the room/);
  assert.doesNotMatch(provider, /data-room-return-status|aria-modal/);
  assert.match(provider, /Returning to the room/);
  assert.match(provider, /requestAnimationFrame\(navigate\)/);
  assert.match(runtime, /const presenting = room\.objectRouteActive && !returning/);
  assert.match(runtime, /data-room-ready=\{ready \? "true" : "false"\}/);
  assert.match(runtime, /data-returning=\{returning \|\| undefined\}/);
  assert.match(controls, /disabled=\{room\.rotation\.y <= -12\}/);
  assert.match(controls, /disabled=\{room\.rotation\.y >= 12\}/);
  assert.match(controls, /disabled=\{room\.rotation\.x <= -7\}/);
  assert.match(controls, /disabled=\{room\.rotation\.x >= 7\}/);
  assert.match(provider, /data-room-runtime-entry-focus/);
  assert.match(controls, /room\.lastObjectId/);
  assert.match(provider, /shouldOpenRoom/);
  assert.match(provider, /watchRoomStartupDeadline/);
  assert.match(entry, /<a[^>]+data-room-retry-control/);
  assert.doesNotMatch(runtime + entry, /useRoomCapability\(/);
  assert.match(readiness, /ROOM_READY_TIMEOUT_MS = 15_000/);
  assert.match(readiness, /data-room-ready", "true"/);
  assert.match(readiness, /roomReadinessDiagnostics/);
  assert.match(readiness, /data-room-transition-phase/);
  assert.match(
    roomQuality,
    /import \{ expectRoomReady, openRoomIfNeeded \} from "\.\/helpers\/room-readiness\.mjs"/,
  );
  assert.match(roomQuality, /context: "starting the slow-return scenario"/);
  assert.match(roomQuality, /context: "completing the slow room return"/);
  assert.match(
    roomReview,
    /import \{ expectRoomReady, openRoomIfNeeded \} from "\.\/helpers\/room-readiness\.mjs"/,
  );
  assert.match(roomReview, /context: "capturing room review evidence"/);
  for (const screen of screens) assert.match(screen, /<ObjectScreen/);
  assert.match(await source("components/play/room-screens/ObjectScreen.tsx"), /data-room-screen/);
});

test("My Room is authoritative and legacy stream links redirect permanently", async () => {
  const [mode, page, layout] = await Promise.all([
    source("lib/server/travel/runtime.ts"),
    source("app/play/page.tsx"),
    source("app/play/layout.tsx"),
  ]);
  assert.doesNotMatch(mode, /PLAY_EXPERIENCE_MODE/);
  assert.match(mode, /travelAtlasMode\(\) === "atlas-v1"/);
  assert.match(page, /permanentRedirect\(legacyObject\.route\)/);
  assert.match(page, /legacyObject\?\.contentSource\.kind === "connector"/);
  assert.match(page, /legacyStream === legacyObject\.id/);
  assert.match(page, /<RoomOverview/);
  assert.doesNotMatch(page, /ClassicPlayExperience|PersonalStreams/);
  assert.match(layout, /<RoomExperienceProvider/);
  assert.doesNotMatch(layout, /roomExperienceEnabled|return children/);
});

test("direct collection parameters are bounded and provider-allowlisted", () => {
  assert.deepEqual(
    collectionQueryFrom(
      {
        q: `  ${"x".repeat(100)}  `,
        filter: "Watching-Now",
        sort: "score",
        page: "42",
        pageSize: "24",
      },
      "myanimelist",
    ),
    {
      query: "x".repeat(80),
      filter: "watching-now",
      sort: "score",
      page: 42,
      pageSize: 24,
    },
  );

  assert.deepEqual(
    collectionQueryFrom(
      {
        q: "unsafe\u0000query",
        filter: "../../private",
        sort: "score",
        page: "999999999999999999999",
        pageSize: "24items",
      },
      "hardcover",
    ),
    {
      query: "",
      filter: "",
      sort: "",
      page: 1,
      pageSize: 12,
    },
  );

  assert.equal(
    collectionQueryFrom({ sort: "playtime" }, "steam").sort,
    "playtime",
  );
  assert.equal(
    collectionQueryFrom({ sort: "playtime" }, "myanimelist").sort,
    "",
  );
});

test("Discogs parameters reject unknown sorts and unsafe dynamic tokens", () => {
  assert.deepEqual(
    discogsQueryFrom({
      q: "  Blue Logic  ",
      format: "Vinyl",
      decade: "1990s",
      sort: "year",
      page: "2",
      pageSize: "36",
    }),
    {
      view: "gallery",
      query: "Blue Logic",
      format: "vinyl",
      decade: "1990s",
      sort: "year",
      page: 2,
      pageSize: 36,
    },
  );

  assert.deepEqual(
    discogsQueryFrom({
      format: "vinyl<script>",
      decade: "1990s/../../",
      sort: "recent",
      page: "2oops",
      pageSize: "0",
    }),
    {
      view: "gallery",
      query: "",
      format: "",
      decade: "",
      sort: "",
      page: 1,
      pageSize: 12,
    },
  );

  assert.equal(discogsQueryFrom({ view: "gallery" }).view, "gallery");
  assert.equal(discogsQueryFrom({ view: "unsafe" }).view, "gallery");
  assert.equal(discogsQueryFrom({ view: "pattern" }).view, "pattern");
});

test("projected gallery state is canonicalized before RSC serialization", () => {
  assert.deepEqual(
    collectionQueryFromGallery(
      {
        query: "  finished  ",
        filter: "Completed",
        sort: "rating",
        page: 3,
        pageSize: 24,
      },
      "hardcover",
    ),
    {
      query: "finished",
      filter: "completed",
      sort: "rating",
      page: 3,
      pageSize: 24,
    },
  );
  assert.deepEqual(
    discogsQueryFromGallery({
      query: "ambient",
      format: "vinyl",
      decade: "2000s",
      sort: "artist",
      page: 4,
      pageSize: 12,
    }),
    {
      view: "gallery",
      query: "ambient",
      format: "vinyl",
      decade: "2000s",
      sort: "artist",
      page: 4,
      pageSize: 12,
    },
  );
});

test("Play overview is provider-free while validated direct routes use closed dispatch", async () => {
  const [page, overview, direct, foundation, screens] = await Promise.all([
    source("app/play/page.tsx"),
    source("components/play/room-platform/RoomOverview.tsx"),
    source("app/play/[objectSlug]/page.tsx"),
    source("lib/server/play-screen-foundation.ts"),
    source("components/play/room-platform/room-screen-registry.ts"),
  ]);
  assert.doesNotMatch(page, /getPublicConnectorSnapshot|getStravaPublicConfig/);
  assert.doesNotMatch(overview, /api\/connectors|getPublicConnector|fetch\(/);
  assert.match(page, /<RoomOverview/);
  assert.match(page, /permanentRedirect\(legacyObject\.route\)/);
  assert.doesNotMatch(page, /ClassicPlayExperience|roomExperienceEnabled/);
  for (const provider of ["myanimelist", "hardcover", "steam"]) {
    assert.match(
      foundation,
      new RegExp(`getCollectionScreenFoundation\\("${provider}"`),
    );
  }
  assert.match(foundation, /satisfies Record<RoomConnectorObjectId, RoomProviderAdapter>/);
  assert.match(direct, /satisfies Record<RoomConnectorObjectId, RoomRouteFoundation>/);
  assert.match(
    direct,
    /object\.contentSource\.kind === "travel-log" && !travelAtlasEnabled\(\)/,
  );
  assert.match(direct, /return ROOM_ROUTE_FOUNDATIONS\[object\.id\]\(query\)/);
  assert.match(screens, /satisfies Record<RoomObjectId, RoomScreenLoader>/);
  for (const screen of [
    "WatchRoomScreen",
    "ReadRoomScreen",
    "ListenRoomScreen",
    "CollectRoomScreen",
    "PlayRoomScreen",
    "MoveRoomScreen",
    "TravelRoomScreen",
  ]) {
    assert.match(screens, new RegExp(`import\\("\\.\\./room-screens/${screen}"\\)`));
  }
  assert.match(direct, /if \(!isRoomConnectorObjectId\(object\.id\)\) notFound\(\)/);
  assert.doesNotMatch(direct, /travel: async|import\(/);
  assert.doesNotMatch(screens, /import\(`|import\([^"']/);
  assert.doesNotMatch(direct, /object\.(provider|meshRoot).*ROOM_/);
});

test("all direct Play routes are no-store publication-backed paths", () => {
  for (const pathname of [
    "/play",
    "/play/watch",
    "/play/read",
    "/play/listen",
    "/play/collect",
    "/play/play",
    "/play/move",
    "/play/travel",
  ]) {
    assert.equal(isPlayPath(pathname), true);
  }
  assert.equal(isPlayPath("/work"), false);
  assert.equal(isPlayPath("/playlist"), false);
});

test("seven authored screens preserve provider, travel, and consent boundaries", async () => {
  const [registry, copy, ...screens] = await Promise.all(
    [
      "../room-platform/room-registry.ts",
      "../../../content/copy/pages/play.md",
      "WatchRoomScreen.tsx",
      "ReadRoomScreen.tsx",
      "ListenRoomScreen.tsx",
      "CollectRoomScreen.tsx",
      "PlayRoomScreen.tsx",
      "MoveRoomScreen.tsx",
      "TravelRoomScreen.tsx",
    ].map((name) =>
      source(
        name.startsWith("../")
          ? `components/play/room-screens/${name}`
          : `components/play/room-screens/${name}`,
      ),
    ),
  );
  const combined = screens.join("\n");
  for (const [id, objectTitle, screenEyebrow, providerId, providerLabel, screenTitle] of [
    ["watch", "TV", "Channel 11", "myanimelist", "MyAnimeList", "Midnight Broadcast"],
    ["read", "Bookshelf", "Shelf light on", "hardcover", "Hardcover", "Bedside Shelf"],
    ["listen", "Music player", "Top Tracks", "spotify", "Spotify", "Pocket Player"],
    ["collect", "Record crate", "Crate 01", "discogs", "Discogs", "Crate Archive"],
    ["play", "Computer", "Desktop 01", "steam", "Steam", "Desktop Library"],
    ["move", "Treadmill", "Cardio feed", "strava", "Strava", "Cardio Television"],
  ]) {
    const structural = roomObjectContract(id);
    assert.equal(structural?.contentSource.kind, "connector");
    assert.equal(structural?.contentSource.provider, providerId);
    assert.match(
      registry,
      new RegExp(
        `${id}: \\{[\\s\\S]*?object: SITE_COPY\\.play\\["${id}-title"\\][\\s\\S]*?screenEyebrow: [^\\n]*SITE_COPY\\.play\\["${id}-screen-eyebrow"\\][^\\n]*${providerLabel}[\\s\\S]*?title: SITE_COPY\\.play\\["${id}-screen-title"\\]`,
      ),
    );
    assert.match(copy, new RegExp(`## ${id}-title\\n${objectTitle}`));
    assert.match(
      copy,
      new RegExp(`## ${id}-screen-eyebrow\\n${screenEyebrow}`),
    );
    assert.match(copy, new RegExp(`## ${id}-screen-title\\n${screenTitle}`));
    assert.notEqual(screenTitle, objectTitle);
  }
  assert.equal(screens.filter((screen) => screen.includes("<ObjectScreen")).length, 7);
  assert.match(await source("components/play/room-screens/ObjectScreen.tsx"), /object\.screenEyebrow/);
  assert.match(copy, /## travel-title\nGlobe/);
  assert.match(copy, /## travel-screen-title\nPostcard Planet/);
  const travel = roomObjectContract("travel");
  assert.deepEqual(travel?.contentSource, { kind: "travel-log" });
  assert.equal(travel?.approachPoseId, "travel-approach");
  assert.equal(travel?.meshRoot, "OBJ__travel");
  assert.match(combined, /provider="myanimelist"/);
  assert.match(combined, /provider="hardcover"/);
  assert.match(combined, /provider="steam"/);
  assert.match(combined, /setShowStrava\(true\)/);
  assert.match(combined, /<DiscogsStream/);
  assert.match(combined, /presentation="crate"/);
  assert.match(combined, /routePath="\/play\/collect"/);
  assert.match(combined, /<PostcardPlanet/);
  assert.doesNotMatch(combined, /from\s+["']three["']|<canvas\b|autoplay/i);
});

test("object screens share a shell without taking ownership of provider data", async () => {
  for (const [name, provider, presentation] of [
    ["Watch", "myanimelist", "broadcast-guide"],
    ["Read", "hardcover", "circulation-shelf"],
    ["Play", "steam", "desktop-library"],
  ]) {
    const screen = await source(`components/play/room-screens/${name}RoomScreen.tsx`);
    assert.match(screen, /<ObjectScreen/);
    assert.match(screen, new RegExp(`provider="${provider}"`));
    assert.match(screen, new RegExp(`data-room-collection-presentation="${presentation}"`));
    assert.match(screen, /<CollectionStream/);
    assert.doesNotMatch(screen, /CollectionGallery|CollectionPattern/);
  }
  const shell = await source("components/play/room-screens/ObjectScreen.tsx");
  assert.match(shell, /<ScreenNavigation/);
  assert.match(shell, /<MatchCutSurface/);
  assert.doesNotMatch(shell, /loadConnector|fetch\(|from ["']three["']/);
  const disclosure = await source("components/play/TactileDisclosure.tsx");
  assert.match(disclosure, /<details/);
  assert.match(disclosure, /<summary/);
  assert.match(disclosure, /prefers-reduced-motion/);
  assert.match(disclosure, /Escape/);
});

test("object screens render fully visible at first paint with opt-in entry audio", async () => {
  const matchCut = await source("components/play/room-screens/MatchCutSurface.tsx");
  assert.match(matchCut, /data-match-cut-object=\{objectId\}/);
  assert.match(matchCut, /data-match-cut-surface=\{surface\}/);
  assert.match(matchCut, /data-match-cut-state="settled"/);
  assert.doesNotMatch(matchCut, /animejs|useLayoutEffect|opacity|transform|style=/);
  assert.match(matchCut, /if \(!audioEnabled \|\| objectId === "listen" \|\| objectId === "rig"\) return/);
  assert.match(matchCut, /playCue\(ENTRY_CUE_BY_OBJECT\[objectId\]\)/);
});

test("Collect defines readable ink directly against its recessed catalog", async () => {
  const css = await source(
    "components/play/room-screens/RoomScreens.module.css",
  );
  const rule = css.match(/\.page\s*\{([\s\S]*?)\n\}/)?.[1];
  assert.ok(rule, "Expected a Collect theme rule");
  const color = (name) => {
    const value = rule.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i"))?.[1];
    assert.ok(value, `Expected a literal --${name} color`);
    return value;
  };
  const surface = color("paper");
  for (const token of ["ink", "muted", "blue"]) {
    assert.ok(
      contrastRatio(color(token), surface) >= 4.5,
      `Expected --${token} to meet 4.5:1 against the catalog surface`,
    );
  }
  assert.match(css, /\.display\s*\{[^}]*var\(--paper\)/);
});

test("Travel trip pages expose bounded semantic page-size controls", async () => {
  const [trip, route] = await Promise.all([
    source("components/play/travel/TravelTripLog.tsx"),
    source("app/play/travel/trips/[slug]/page.tsx"),
  ]);
  assert.match(trip, /const PAGE_SIZES = \[12, 24, 36\] as const/);
  assert.match(trip, /aria-label="Photos per page"/);
  assert.match(trip, /firstVisibleIndex/);
  assert.match(trip, /Math\.min\(requestedPage, maximumPage\)/);
  assert.match(route, /noindex: hasPublicQuery\(query\)/);
  assert.match(route, /\^\[1-9\]\\d\*\$/);
  assert.match(route, /raw === "24"/);
  assert.match(route, /raw === "36"/);
  assert.doesNotMatch(route, /parseInt/);
});

test("the project index pins the opening lights and orders other studies by their latest demo change", async () => {
  const { projectIndexOrder, STUDY_UPDATED_ON } = await import("../lib/play-project-order.ts");
  const { SKYLINE_ORDER } = await import("../lib/play-side-projects.ts");
  assert.deepEqual(Object.keys(STUDY_UPDATED_ON).sort(), [...SKYLINE_ORDER].sort());
  for (const day of Object.values(STUDY_UPDATED_ON)) {
    assert.equal(new Date(day).toISOString().slice(0, 10), day);
  }
  const dates = Object.fromEntries(SKYLINE_ORDER.map(id => [id, "2026-01-01"]));
  assert.deepEqual(projectIndexOrder(dates), SKYLINE_ORDER);
  const ranked = projectIndexOrder({
    ...dates, naviwatch: "2026-04-01", namecode: "2026-03-01",
    ridgeway: "2026-03-01", "hero-hold": "2026-02-01",
  });
  assert.deepEqual(ranked.slice(0, 7), [
    "pedal-partner", "naviwatch", "home-pi", "namecode", "ridgeway", "hero-hold", "three-keys",
  ]);
  assert.deepEqual([...ranked].sort(), [...SKYLINE_ORDER].sort());
  assert.deepEqual(projectIndexOrder(dates), SKYLINE_ORDER);
});

test("rooftop examples use clean allowlisted paths outside the eight room objects", async () => {
  assert.equal(roomObjectContract("projects"), null);
  const { projectForStudy, resolveStudy, studyHref, SIDE_PROJECTS, PROJECT_GROUPS, FREQUENCIES, SKYLINE_ORDER } = await import("../lib/play-side-projects.ts");
  const { routeObject } = await import("../components/play/room-platform/room-history.ts");
  const page = await source("components/play/rooftops/RooftopStudy.tsx");
  const ids = SIDE_PROJECTS.flatMap(project => project.studies);
  assert.deepEqual(FREQUENCIES.map(group => group.id), ["tools", "featured", "sound", "games", "fieldwork"]);
  assert.deepEqual(SKYLINE_ORDER, [
    "pedal-partner", "naviwatch", "home-pi",
    "three-keys", "sunrise", "orbit",
    "drop-d", "chord-positions", "at-the-station",
    "lantern-crew", "psp-listings", "namecode",
    "cedar-trace", "ridgeway", "hero-hold",
  ]);
  assert.deepEqual(PROJECT_GROUPS.at(-1), { id: "tools", studies: ["naviwatch", "home-pi"] });
  assert.deepEqual(PROJECT_GROUPS.find(group => group.id === "sound")?.studies,
    ["drop-d", "chord-positions", "pedal-partner"]);
  assert.deepEqual(PROJECT_GROUPS.flatMap(group => group.studies).sort(), [...ids].sort());
  assert.deepEqual(FREQUENCIES.flatMap(group => group.signs.map(sign => sign.study)), SKYLINE_ORDER);
  assert.deepEqual([...SKYLINE_ORDER].sort(), [...ids].sort());
  for (const { signs } of FREQUENCIES) {
    assert.equal(signs.length, 3);
    assert.equal(new Set(signs.map(sign => sign.object)).size, signs.length);
    for (const sign of signs) assert.ok(roomObjectContract(sign.object), sign.study);
  }
  assert.equal(new Set(SIDE_PROJECTS.map(project => project.id)).size, 13);
  assert.equal(ids.length, 15);
  assert.equal(new Set(ids).size, 15);
  assert.deepEqual(SIDE_PROJECTS.map(({ studies }) => studies[0]), [
    "at-the-station", "chord-positions", "hero-hold", "sunrise", "drop-d",
    "psp-listings", "cedar-trace", "lantern-crew", "ridgeway", "three-keys",
    "naviwatch", "pedal-partner", "home-pi",
  ]);
  assert.equal(projectForStudy("three-keys")?.id, "reabd");
  assert.equal(projectForStudy("namecode")?.id, "commander");
  for (const invalid of ["", "unknown", "constructor", "__proto__", "cedar", "Cedar-trace", "cedar-trace?view=directory", "ridgeway#rooftop"]) {
    assert.equal(resolveStudy(invalid), undefined, invalid);
    assert.equal(projectForStudy(invalid), undefined, invalid);
  }
  for (const project of SIDE_PROJECTS) for (const id of project.studies) {
    assert.equal(projectForStudy(id), project);
    assert.deepEqual(resolveStudy(id), { project, current: id });
    assert.equal(studyHref(id), `/play/projects/${id}`);
    assert.equal(routeObject(studyHref(id)), null);
  }
  const { listings } = JSON.parse(await source("content/presentation/play-psp-listings.v1.json"));
  assert.equal(listings.length, 3449);
  assert.equal(new Set(listings.map(row => row.title)).size, 2147);
  for (const row of listings) assert.deepEqual(Object.keys(row), ["title", "region", "listedAt", "displayedSize", "disc"]);
  assert.doesNotMatch(page, /use client|\bfetch\(|connector|provider|room-3d|dangerouslySetInnerHTML/iu);
  const { cedar, road, hold } = JSON.parse(await source("content/presentation/play-projects.v1.json"));
  assert.deepEqual([cedar.id, road.id, hold.id], ["cedar-trace", "ridgeway", "hero-hold"]);
  for (const { source: revision, href } of [cedar, road, hold]) {
    assert.match(revision, /^[a-f0-9]{40}$/u);
    assert.equal(new URL(href).origin, "https://github.com");
    assert.ok(href.includes(`/blob/${revision}/`));
  }
  assert.equal(cedar.designs.length, 4);
  for (const plan of cedar.designs) {
    assert.equal(plan.peakChanges.length, 4);
    assert.equal(plan.accepted, 4);
    assert.equal(plan.eligible, plan.costUSD <= 200000 && plan.reduction >= 6 &&
      plan.peakChanges.every(value => value <= 0));
  }
  assert.deepEqual(cedar.designs.filter(d => d.eligible).map(d => d.id), ["ALT-207"]);
  const total = cells => cells.reduce((a,b) => a+b, 0);
  assert.deepEqual(road.cases.map(({ baseline, candidate }) => {
    for (const cells of [baseline, candidate]) {
      assert.equal(cells.length, 48);
      assert.ok(cells.every(n => Number.isFinite(n) && n >= 0));
    }
    return (100 * (total(candidate) / total(baseline) - 1)).toFixed(2);
  }), ["47.35", "59.59", "65.65", "64.77"]);
  assert.deepEqual([hold.storyboard.width, hold.storyboard.height], [320, 180]);
  assert.deepEqual(hold.storyboard.frames.map(({ frame, x, y, width, height }) =>
    [frame, x, y, width, height]), [[1, 128, 43, 41, 100], [38, 138, 43, 41, 100], [75, 148, 43, 41, 100]]);
  assert.deepEqual(hold.before, { durationSeconds: 8, measuredFrames: 75, findingKinds: ["duration"] });
  assert.deepEqual(hold.after, { durationSeconds: 5, measuredFrames: 75, findingKinds: [] });
});

test("rooftop choices send the same values to the window grid as the local studies", async () => {
  const { skySignal } = await import("../components/play/rooftops/sky-signal.ts");
  const { cedar, road } = JSON.parse(await source("content/presentation/play-projects.v1.json"));
  const lit = signal => signal.lights.filter(value => value > 0).length;
  assert.equal(skySignal("at-the-station", "1").effect, "train");
  assert.equal(skySignal("at-the-station", "0").effect, undefined);
  assert.equal(lit(skySignal("chord-positions", "×5×565")), 8);
  assert.equal(lit(skySignal("chord-positions", "8××987")), 8);
  const start = skySignal("orbit", "0"), end = skySignal("orbit", "40");
  assert.equal(start.lights.length, 72);
  assert.ok(start.lights[48] === 1 && end.lights[59] === 1 && end.lights[48] < 1);
  assert.equal(lit(skySignal("hero-hold", "0")), 2 * 8);
  assert.equal(lit(skySignal("hero-hold", "1")), 2 * 5);
  const films = Array.from({ length: 5 }, (_, i) => skySignal("three-keys", String(i)).lights.join(""));
  assert.equal(new Set(films).size, 5);
  assert.ok(lit(skySignal("sunrise", "0")) < lit(skySignal("sunrise", "2")));
  assert.equal(lit(skySignal("drop-d", "f".repeat(64))), 72);
  assert.equal(lit(skySignal("drop-d", "0".repeat(64))), 0);
  const sections = ["0", "1", "2"].map(i => skySignal("psp-listings", i).lights.join(""));
  assert.equal(new Set(sections).size, 3);
  assert.ok(!skySignal("orbit", "left").lights.includes(-1));
  for (const side of ["center", "right"]) assert.ok(skySignal("orbit", side).lights.includes(-1));
  assert.equal(lit(skySignal("lantern-crew", "121100")), 5 * 6);
  assert.ok(skySignal("namecode", "miss").lights.includes(-1));
  assert.ok(!skySignal("namecode", "confirm").lights.includes(-1));
  const { illustrations } = JSON.parse(await source("content/presentation/play-cedar-screen.v1.json"));
  assert.deepEqual(illustrations.slice(0, 4).map(p => p.peakChanges), cedar.designs.map(p => p.peakChanges));
  illustrations.forEach(({ peakChanges }, i) => {
    const { lights, effect } = skySignal("cedar-trace", String(i));
    assert.equal(effect, "rain");
    assert.equal(lights.filter(value => value < 0).length, 8 * peakChanges.filter(v => v > 0).length);
  });
  const max = Math.max(...road.cases.flatMap(c => [...c.candidate, ...c.baseline]));
  road.cases.forEach(({ candidate }, i) => {
    const { lights } = skySignal("ridgeway", String(i));
    candidate.forEach((value, j) => {
      const x = Math.floor(j / 4), y = 4 - j % 4;
      assert.equal(lights[y * 12 + x], Math.sqrt(value / max));
    });
  });
});

test("rooftop tools show watch screens, VEX views, the lamp and missed check-ins on the window grid", async () => {
  const { skySignal } = await import("../components/play/rooftops/sky-signal.ts");
  const toolLights = (study, value) => {
    const signal = skySignal(study, value);
    assert.equal(signal.study, study);
    assert.equal(signal.lights.length, 72);
    assert.ok(signal.lights.every(light => [-1, 0, 1].includes(light)));
    return signal.lights;
  };
  const watch = ["face", "today", "week", "cue", "answer"];
  assert.equal(new Set(watch.map(view => toolLights("naviwatch", view).join(""))).size, watch.length);
  assert.ok(toolLights("home-pi", "lit").includes(1));
  assert.ok(toolLights("home-pi", "dark").every(light => light === 0));
  const views = ["screen", "level", "inside", "jacks", "tune", "bend", "0", "6", "12", "18"];
  assert.equal(new Set(views.map(view => toolLights("pedal-partner", view).join(""))).size, views.length);
  // Three missed messages turn three of the four arrival slots into warnings.
  assert.ok(!toolLights("home-pi", "0").includes(-1));
  assert.equal(toolLights("home-pi", "1").filter(light => light < 0).length, 3 * 8);
});

test("the VEX studio has one complete turn, a matching cutaway and four firmware screens", async () => {
  const { default: sharp } = await import("sharp");
  const root = new URL("../public/assets/play/projects/vex/", import.meta.url);
  const angles = Array.from({ length: 24 }, (_, i) => `angle-${String(i).padStart(2, "0")}.webp`);
  const images = [...angles, "inside.webp", "listening_riff.png", "tuner_in_tune.png", "drill_bend.png", "levelup_banner.png"];
  const views = new Set();
  for (const name of images) {
    const bytes = await readFile(new URL(name, root));
    const { width, height, format } = await sharp(bytes).metadata();
    assert.equal(width, height, name);
    if (name.endsWith(".png")) assert.deepEqual([width, format], [240, "png"]);
    else {
      assert.equal(format, "webp");
      assert.ok(width >= 700, name);
      views.add(bytes.toString("base64"));
    }
  }
  assert.equal(views.size, angles.length + 1);
});
