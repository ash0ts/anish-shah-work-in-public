# My Room, 2001 — current architecture

This document is the implementation and operations authority for the shipped
room. Historical prototype RFCs are intentionally not retained in the active
documentation tree.

## Route contract

My Room is the authoritative Play experience:

| Route | Object | Source |
| --- | --- | --- |
| `/play` | semantic room overview | none |
| `/play/watch` | graphite television | MyAnimeList |
| `/play/read` | wooden bookshelf | Hardcover |
| `/play/listen` | pocket player | Spotify |
| `/play/collect` | record crate | Discogs |
| `/play/play` | beige computer | Steam |
| `/play/move` | treadmill television | Strava |
| `/play/travel` | tabletop globe | owner-published Travel atlas |
| `/play/rig` | music corner | reviewed local guitar rig |

`/play` performs zero connector or Travel reads. Each object route dispatches
through a closed structural contract and a matching literal executable map.
It requests only its associated public connector projection, sanitized Travel
publication, or local rig manifest. Unknown slugs 404. Query variants are noindexed. Provider data,
artwork, Travel photos, and embeds stay in the DOM and never enter the room
Canvas.

## Semantic-first shell

`app/play/layout.tsx` installs the room state provider. `RoomOverview` renders
the poster and eight illustrated, ordinary links server-side. Visiting `/play` opens the
eligible Room or Pocket Room directly. `?view=directory` selects the static
list. The original poster and links stay usable until the scene reports stable
frames; only then does the runtime take focus and make the overview inert.
The loading runtime stays measurable but hidden, without a second poster or
hidden shell animation. The server owns the overview styles and sends only
the entry status and announcement strings through the early client boundary.
Entry and renderer share one WebGL2 verdict. Preflight follows first paint
when available. A twelve-second foreground startup deadline covers a stalled
probe, import, or scene. Hiding the tab pauses startup without reporting failure.
After a recoverable error, **Retry 3D room** refreshes any failed first-party
renderer preloads within a three-second budget, then loads a fresh document.
This avoids reusing failed module loads in WebKit without refreshing healthy
visits. Selecting an object cancels either startup or a pending retry.
**Objects → Use objects list** and Escape preserve the choice of a static
view until another explicit entry. The header remains reachable; the room is
a main landmark, not a modal. Direct object routes stay usable without the
renderer. Browser Back and the explicit return control preserve the live
camera view and focus **Objects**; reopening the panel focuses the last
visited object. Static returns focus the corresponding illustrated link.

The seven connector and Travel screens share `room-screens/ObjectScreen.tsx`: one compact title,
semantic object switcher, engraved hardware frame, and cancellable match cut.
The shell never reads provider data. Each wrapper still owns one existing
provider or Travel component; no inactive collection is loaded.

Watch posters, Read books, Games cartridges, and Collect sleeves use native
`TactileDisclosure` details. Opening reveals saved metadata and its source link;
Escape closes the item and restores its summary focus. Anime.js adds one short,
cancellable spring, with no idle loop or new physics dependency. GET filter links
and disclosures remain usable without JavaScript. Collect opens its catalog by
default; `?view=pattern` selects the optional pressing matrix. Listen retains its
single-owner needle animation and consent-gated playback, with explicit previous
and next track controls. Move keeps consent/profile fallback first. Travel adds
only a decorative, non-hit-testing orrery and optional trip notes around its
existing geographic and semantic controls.

The eight screen loaders, object definitions, scene objects and focus targets
use closed registries with identical keys. Provider adapters contain only the six
connector objects; Travel and Rig have concrete local-domain routes. Route parameters,
D1 values, mesh metadata, or provider payloads cannot select executable
modules. Travel is removed from every public room surface when its feature gate
is disabled.

Rig is the eighth destination. It exposes the reviewed local gear collection and
keeps guitar/setup/bank/deck selections in bounded GET parameters. Its illustrated
workbench uses shared room return/focus navigation and the room screen loader.
The seven device objects and their actions are defined in
`lib/rig-object-contract.ts`; public facts remain in the gear manifest.

## Optional Three.js runtime

All Three/R3F imports live under `components/play/room-3d/**` and are reached
through lazy client boundaries after Play navigation and capability detection.
The explicit directory never imports the renderer. The
Canvas is `aria-hidden`, outside keyboard order, and never replaces the semantic
directory.

The capability gate requires all of the following:

- desktop viewport at least 1100 CSS pixels with a fine pointer, or Pocket
  viewport at least 320×560 with coarse pointers supported;
- no reduced-motion or forced-colors preference;
- Save-Data disabled;
- document visible and below the zoom fallback threshold; and
- a successful WebGL2 probe.

Eligible Room entry probes WebGL2 in a short-lived, first-party OffscreenCanvas
worker when supported. It loads no renderer or content and has three seconds to
report its verdict. On success the tiny context stays alive through the first
stable scene draw, so allocating the visible canvas does not block on the
probe's teardown. The parent releases it on readiness, cancellation, error, or
after at most twelve seconds of handoff time. Older browsers retain the
DOM-canvas probe. Motion/data-saving/viewport exclusions are checked first, and
late results cannot override a newer capability decision.

Pocket acquires WebGL2 when its visible canvas attaches. Three reuses that
context after measuring the stage, separating driver setup from renderer
initialization. If acquisition fails, the eight links and retry stay available.

While the poster is visible, Pocket builds each instrument and paints the
facade and CRT artwork in small batches. It checks a three-millisecond budget
between steps and starts the skyline on a separate frame. Each sign separates
its lettering and surface texture across frames. The renderer
links the skyline shaders against the same offscreen target used for drawing,
then uploads the signs before drawing the city once into a texture. A WebGL2
fence lets that draw finish before scene uploads begin. An interrupted build
releases the fence, temporary geometry and textures. Resizing and changing projects
keep the same layout and artwork.

Pocket starts linking the atlas and rig shaders before its first full draw.
It uploads the shared texture once on a separate demand frame so the first
scene draw doesn't also generate mipmaps. With parallel shader compilation
it checks completion without blocking, then lets Three reflect one program
per demand frame, including the ordinary link diagnostics. The poster and
directory remain usable until the scene completes two draws. WebGL2 fences
confirm each startup draw without blocking input or repeatedly drawing the
scene while waiting for the GPU. No fences run during interaction.

An ineligible device never requests the 3D chunk and keeps the poster plus
directory. Context loss or runtime failure permanently falls back for the
session. The reviewed high tier uses Drei Fisheye; frame-health checks downgrade
to wide perspective when the fisheye path misses its budget.

The seven baked destinations have original authored geometry: a gothic CRT cabinet,
book-filled reading corner, portable music deck and headphones, turntable and
record crate, computer desk, industrial treadmill, and armillary-style globe.
The globe uses an original printed map from the material atlas. It contains
no Travel geography or publication data. An eclipse city window, asymmetric cathedral ribs, and a circuit-pattern
rug frame the midnight-indigo workshop. A suspended mechanical bat is purely
decorative: it glances toward the hovered, focused, or selected destination and
settles, with no additional destination, hit target, AI, or idle loop. The draft remains
a local art review, not a production release.

Original geometry and UVs come from `scripts/room/author-gothic-room.py`, pinned
to **Blender 5.2.3 LTS**. Its editable source, packed original 512×512 material
atlas, exported source GLB, and provenance hashes live in
`assets/room/gothic-hardware/`, outside deployed assets. The atlas contains
procedural material patches. The renderer blends mip levels during camera motion.
The authoring pass casts short ambient rays and directional shadow rays in
the assembled scene, then bakes the results and local light pools into vertex
colors. Grids on the walls, floorboards, rug and desks receive the shadows.
The lamp and rear window cast warm and cool light across the furniture.
The two guitar stands, bench, pedalboard and amp have separate baked
contact shadows on the floor. The two CRTs share a glass patch
on curved surfaces behind their response strokes. No live lights or shadow
maps are needed.

To edit and export:

1. Change the authoring script and `scripts/room/gothic-layout.json`; the latter
   owns placements, hit proxies, shell occluders, physical motion pivots, and
   the completed-object inventory.
2. Run `npm run room:author` with the pinned Blender available on PATH. This
   regenerates the editable `.blend`, source GLB, atlas, and provenance. Avoid
   hand-editing generated outputs; port reviewed Blender edits into the script.
3. Run `npm run room:assets`. glTF Transform removes unused normals and
   tangents from the unlit meshes before welding and Meshopt compression.
   It strips PNG metadata and writes the hashed deployable GLB plus its
   measured manifest. CI needs Node, not Blender: `room:assets:check` verifies
   source/provenance hashes and reproduces the optimized bytes offline.
4. Review desktop and Pocket views before replacing the posters.

`room-scene-layout.ts` adds the original code-authored music corner to this baked
base. `rig-room-model.ts` builds deterministic colored triangles for all seven
music devices; `RigRoomObject.tsx` renders them as one unlit mesh and one material.
It uses that same mesh for hit testing, so gaps between gear stay clickable
through to props behind it. It requires no texture, inventory or provider preload.
Keep this explicit source distinction: never modify the generated manifest to
claim the new mesh exists inside the old GLB. The static directory supplements
the original poster with the music-corner illustration and semantic link.

### After Dark

**Side projects** reveals the three lights outside the room. **Next** and the
tower advance one set. **All projects** opens the illustrated index with
the same three favorites first. The eight object routes keep their actions.

| Tower position | Left, lower and right lights |
| --- | --- |
| 1 | PedalPartner, NaviWatch and Home Pi |
| 2 | Reabd, Etch and FlowBlock’s Orbit |
| 3 | Toraneko, TabToPitch and Nihongo Partner with Quizumi |
| 4 | Commander, Myrient and Boxjack |
| 5 | Cedar Trace, Ridgeway and FlowBlock’s take review |

The index ranks the remaining studies by the last substantive change to the
demonstration on this site. Update its `STUDY_UPDATED_ON` entry in
`lib/play-project-order.ts` when the example or interaction changes. Use
the calendar date of that change. Dependency updates and routine rebuilds
leave the order alone. Same-day changes follow tower order. The tower keeps
its fixed sets so each light in a set responds to a different room object.

`lib/play-side-projects.ts` maps 13 projects to 15 studies. The tower cycles
through five sets of three lights. The directory groups studies by eight subjects,
placing PedalPartner under Sound and NaviWatch and Home Pi under Everyday tools.
The two FlowBlock views cross-link, as do Commander and Boxjack.
Escape returns to the initiating control without
remounting the room. Store visited state by starting study. Keep wording in the
Play deck. `lib/play-project-copy.ts` reads the labels without importing media
or controls. The object directory still lists every study by subject.

Use `studyHref(id)` for a shareable path such as `/play/projects/cedar-trace`.
Every study has a direct path without a query or fragment.
`app/play/projects/[study]/page.tsx` presents one example, with links to
**Objects list** and **All projects**. Each of the 15 studies owns its
heading, context and interaction. `RooftopStudy.tsx` mounts the same
component with an h1 on its own page or h2 in the room. It handles the
optional source or companion links and the skyline response. Keep the
full index on its own route. Every page works without JavaScript and
starts no 3D renderer. Unknown studies return 404.

Old `/play?view=directory&rooftop=<id>#rooftop` bookmarks still open an
example below the object directory. Both routes use `resolveStudy` to match
exact IDs. A missing, repeated or unknown study leaves the directory unchanged.
The original three anchors on `/play/projects` now lead to the matching rows.

`components/play/rooftops` reads reviewed examples. Keep data under
`content/presentation` and local media under `public/assets/play/projects`.
Room entry fetches no study media. Audio requires a play action.

- `play-projects.v1.json` holds the original examples. The Cedar Trace budget
  comparison uses `play-cedar-screen.v1.json` for five budgets. Keep the
  four retained examples, 220 guided designs and 699 benchmark alternatives
  distinct. The exporter checks the guided rows against the full benchmark.
  `FieldScenes.tsx` draws five plans with their added treatment quantities.
  Their positions are illustrative. The fifth is ALT-006, the sole guided
  plan to pass at $185,000. Use its four peak differences for its skyline
  signal too. Ridgeway compares the same 48 model cells before and after
  the proposal, with one intensity scale across all four scenarios.
  The electrical current represents modeled connectivity. The example
  contains no wildlife counts or real crossing locations.
- The directory opens FlowBlock on `orbit`, with `hero-hold` as a second
  tab. The two stable links and the nine approved primary agent studies
  keep their existing IDs. `play-orbit.v1.json` stores three five-second
  camera moves in the authored studio. Each has 41 poses for the camera and
  operator. The right path meets the light stand, the center path puts the
  operator against the case and the left path clears both. These are
  modeled clearances. The viewfinder is illustrative. Without JavaScript
  each radio shows the relevant pose and the verdict for that whole path.
  Play runs once on request. The separate take review compares the same
  five-second synthetic clip with two briefs. Only the requested duration
  changes.
  Run `scripts/extract-flowblock-orbit.mjs` separately from the pinned
  FlowBlock checkout. Its regression fixture adds the center check to the
  two bearings recorded in the integration test. `scripts/export-play-orbit.mjs`
  verifies the reviewed digest and reads only that offline JSON.
- Reabd keeps the `three-keys` path. Its five approved music videos share a
  native player with controls and `preload="none"`. Keep the flashing imagery
  and sound warning before playback. Choosing a film changes the room lights
  and poster. Only pressing play may start playback or load video bytes.
  Keep direct links to all five files available without JavaScript.
- Etch reconstructs the grayscale source from its procedural masks.
  The scattered prints come from the tool. The curved prints are separate
  lettering studies. Both compare against the same source. The split stays
  centered without JavaScript and otherwise persists across styles and zooms.
- `Vex.tsx` shows the PedalPartner R1.3 CAD assembly, cutaway, ports and four
  firmware screens. Preserve the first angle and native view choices without
  JavaScript. `VexTurntable.tsx` selects one of 24 projections by drag or
  keyboard. The view, angle and display controls drive the room lights.
- `PracticeTools.tsx` presents five original simulator captures from
  NaviWatch `8f53c7e` under `art/store`. The watch case comes from
  `tools/field-guide/watch.svg`. The screens use fictional examples from
  different days. Never request a microphone or a watch connection.
  Home Pi uses the living room from the household guide at `d5d59a9`
  (`docs/guide/art/home-1.svg` with label lines removed), an optional
  lamp switch and a separate outside receiver. The missed check-ins
  follow the fictional times in `08-watch.json`. Never contact a device.
- `Station.tsx` demonstrates the Quizumi subtitle workflow using the
  original station dialogue and particle choices from Nihongo Partner
  `0624965`, `src/sample/dialogue.ts`. No user files or media are involved.
- TabToPitch uses eight CC0 synthesized guitar strums. The two positions
  and the high string pitches follow the score at `bcf8125`. The five
  Toraneko stems and rhythm tab come from a separate example, bars 5 and
  6 of the same score for that demo. `Guitar.tsx` keeps native playback
  and `preload="none"`. Enhanced players stop the previous part and use
  recorded time for the playhead. Reduced motion hides the sweep.
- `Commander.deck.ts` counts a shared card once, in cents. A missing quote
  keeps the balance unknown. The eight fictional card illustrations come
  from the same tabletop fixture. Namecode uses its 20 symbols, with
  eight blue, seven red, four neutral and one assassin. The single
  local turn uses the same screen for both players. A native form reset
  clears both choices without JavaScript.
- `scripts/room/export-psp-listings.mjs` verifies the complete March 30
  capture before dropping original filenames. It keeps row order, title,
  region tags, disc number, listing timestamp and the displayed size.
  `play-psp-examples.v1.json` carries only totals and ranks for the room.
  The 3,449 listings have 2,147 distinct title strings. The 28 region tags
  can overlap. Totals are estimates from rounded sizes, including all
  matching listings across pages. Only the standalone memorial imports
  `lib/server/play-archive.ts` and `play-psp-listings.v1.json`. Keep the
  table read-only and bounded to 24 rows per page. Older bookmarks can
  highlight a row. Neither the screen nor the table links to individual
  items, files or an external catalog.
- `psp.webp` is a front render of [Sony PSP by Ilya Ostrovsky](https://sketchfab.com/3d-models/sony-psp-dca89d10ec304d0cab76837750df7761),
  licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  The original model is in Myrient Memorial at `f2cb46d`. The static render
  replaces its display with a transparent opening for the HTML menu.
  Keep the visible credit and license with the viewer. Both the menu and
  directional pad use native radio controls.

`after-dark-city.ts` draws the orthographic skyline when the layout or signs
change, then releases the temporary meshes and multisampled framebuffer. Its two
shaders stay linked while the room is open. Linking them for every change would
hold the page until the GPU finished the frames already queued.
During a retune, a 740 ms timer releases the old texture and restores the
project controls even if the renderer stops drawing frames. A resize or
unmount cancels the timer and releases the texture.

Closing a project reverses the opening animation. The dialog releases focus
when the animation ends or after the full return duration (183 ms), whichever
comes first. Reduced motion and forced colors skip the animation.

`sky-signal.ts` maps example controls to a 12 by 6 grid. The dialog and the
building windows display the same pattern. The shader uses the inverse
projection of the front panes. For roofs cut off by the frame, the upper-left
facade repeats the pattern. Choosing the correct particle also sends the train
across the skyline. Drainage choices add rain. Closing an example replays the
latest response for small screens. Visit lights last only while the room is
mounted. These effects require no storage or extra scene draws.

`AfterDarkSky.tsx` projects that texture and a procedural mist shader behind
the room, using the current lens. `rooftop-layout.ts` places the beacons,
keyboard targets and hit regions in the same coordinate system. The controller
checks the room ray first and applies the existing gesture cancellation rules
to the sky. Lights respond immediately. A 75 ms pause over a related object
reveals its rooftop and starts a smaller preview of its selection motion.
There is no idle animation. `AfterDarkInterior.tsx` batches the two wall faces,
picture tubes and light spill into three draws. The steady scene budget includes
the sky plane, interior effects, atlas tints and rig, totaling 19,073 triangles,
21 draws and 16 materials for eight room destinations.

The decoded baked room contains 15,191 triangles, 16 draw calls, one material,
and one embedded atlas. Hard ceilings remain 20K triangles, 30 draws, 16
materials, and 350,000 GLB bytes. The decoder ships locally. The atlas plugin
validates PNG dimensions before decoding its embedded bytes directly, avoiding
blob-URL fetches without widening CSP. Decode failure falls back to the static
directory rather than silently presenting untextured white geometry.
Each object has a short selection response; animation invalidates only until settled.
The platter and globe rotate around their authored centers, music-player
buttons depress, the selected book advances and screens illuminate. The rig
changes only the pilot lights and pedalboard LEDs in its existing color buffer.
These are bounded, reversible responses, not idle loops or provider content.
It uses one Canvas, bounded rotation, explicit view
controls, bounded zoom, no physics, no orbit controls, no pan/inertia, and no autoplay or
scroll capture. The room has no idle animation requirement.

When the reviewed neutral room composition changes, capture that pose and run
`npm run room:poster -- <desktop-stage.png> <pocket-stage.png>`. The second
capture keeps the portrait fallback aligned with the Pocket camera. The tool emits content-hashed AVIF
and WebP fallbacks under `public/assets/play` and enforces the 200 KB budget for
each format. Update the poster imports and remove superseded hashes in the same
reviewed change.

`npm run room:preview` serves the existing build on loopback port 4199 with
synthetic fixtures and Simulation disabled/authored-only. Open `/play`; no
Studio, provider refresh, Gemini, or production data is available here. PR #82
remains dormant and separate from the Room draft.

## Pocket Room

Eligible coarse-pointer viewports receive a separate portrait composition only
after Play navigation and capability checks. It reuses the first-party GLB but
uses a perspective camera. Drags retain their exact bounded angle. The three
authored horizontal stops apply only to explicit turns using keys or buttons.
Pocket shares the live Room toolbar. It never downloads the desktop
fisheye module. Save-Data, reduced motion, forced colors, high zoom, failed
WebGL, sustained frame misses, or context loss keep the complete poster and
directory instead. If the renderer fails after the room is ready but before
entry focus lands, focus returns to the last invoked object link or Watch.
Focus already on the site navigation or an object page stays there. Focus
recovery, its status announcement, and mouse selections wait for the next
frame, but no longer than 100 ms when the browser stops drawing.

Pocket taps use same-object pointer down/up with a larger movement threshold.
A second contact cancels a tap and starts pinch zoom; both contacts must clear
before a new tap can start. Drag, resize, cancellation, and lost capture never
activate an object.

Both Room canvases measure untransformed layout dimensions (`offsetSize`).
Camera movement leaves the WebGL drawing buffer untouched. Viewport changes
resize the renderer and fit the camera to the authored room outline. The
drawing buffer is capped separately from CSS size: 650K pixels for Pocket and
1.225M for desktop, with the existing 1.15 and 1.25 DPR ceilings.
The desktop fisheye samples the projected lens at up to 1,024 physical pixels
per cube face after DPR scaling. Pocket uses native edge antialiasing when
available and keeps its perspective camera and existing drawing buffer cap.
The initial graphics probe follows the first contentful paint, so driver startup
cannot hold up the usable HTML/poster. Browsers without Paint Timing yield two
animation frames. If a browser accepts a paint observer but sends no event,
a one-second fallback keeps automatic entry available.

## Input and transitions

Drag to turn or tilt, or use the arrow keys on the focused scene and the
buttons in **View**. The toolbar steps zoom to 100%, 120%, 140%, or 160%;
touch pinch works inside the scene. **Fit** resets zoom and angle. Wheel
scrolling and browser zoom outside the scene are unaffected. Zoom moves the
camera used by both the renderer and the raycaster, including the desktop
fisheye and its perspective fallback.

**Objects** opens the eight illustrated shortcuts; **View** contains angles,
gesture help, and opt-in sound. Escape closes an open panel and restores
focus before it can exit the Room. An eight-pixel desktop threshold separates
click from drag, pointer down/up must resolve to the same hit target, and
occluders win nearest-hit resolution. The globe and guitar rig use their
rendered surfaces rather than bounding boxes that cover the Music player
through gaps. Other props retain their forgiving hit proxies.

`RoomViewCamera.tsx` orbits the fitted center with a level horizon. The
room stays fixed. Selection immediately starts the physical prop response and
a 280 ms camera move toward its authored local point. The camera holds its
final view at full opacity until navigation commits. The destination appears
at its final size. A newer selection supersedes the old one, and returning
restores the saved angle, zoom and focus. Reduced motion applies the final
state immediately. The parked room and live status
cover asynchronous returns without a duplicate full-screen overlay. Route/history
helpers, focus scheduling, and transition ownership live in separate modules.

## Data and privacy invariants

- No connector or Travel fetch occurs on the room overview.
- No inactive provider, artwork, iframe, or screen chunk is preloaded.
- Spotify and Strava third-party frames remain consent-gated.
- Preview fixtures are accepted only in the exact preview tier.
- `/play/**` is dynamic and private/no-store; hosted tier/origin checks still apply.
- Room interaction and provider content are not written to request logs.

## Validation

Browser Quality verifies server foundations, direct-route connector isolation,
zero Three/R3F bytes outside Play or in the explicit directory, capability fallbacks, click-versus-drag,
focus restoration, context loss, reduced motion, forced colors, Save-Data,
reflow, screenshots, and Lighthouse budgets. The shared readiness helper waits
for semantic room state with a 15-second SLO and captures diagnostics on failure.

Use [Testing](../testing.md) for local commands and
[Staging releases](../operations/staging.md) for live provider
and Safari acceptance.
