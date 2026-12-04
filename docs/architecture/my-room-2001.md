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
the poster and eight ordinary links server-side. Visiting `/play` opens the
eligible Room or Pocket Room directly. `?view=directory` selects the static
list. The original poster and links stay usable until the scene reports stable
frames; only then does the runtime take focus and make the overview inert.
The loading runtime stays measurable but hidden, without a second poster.
Objects list and Escape preserve that choice until another explicit
entry. The header remains reachable; the room is a main landmark, not a modal. Directly
loading an object route renders its useful collection screen without creating
the room. Browser Back and the explicit return control remain authoritative;
focus returns to the corresponding semantic object control.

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
worker when supported. It loads no renderer or content, returns one boolean,
and terminates after a result, error, or three-second deadline. Older browsers
retain the DOM-canvas probe. Motion/data-saving/viewport exclusions are checked
first, and late results cannot override a newer capability decision.

An ineligible device never requests the 3D chunk and keeps the poster plus
directory. Context loss or runtime failure permanently falls back for the
session. The reviewed high tier uses Drei Fisheye; frame-health checks downgrade
to wide perspective when the fisheye path misses its budget.

The seven baked destinations have original authored geometry: a gothic CRT cabinet,
book-filled reading corner, portable music deck and headphones, turntable and
record crate, computer desk, industrial treadmill, and armillary-style globe.
The globe's decorative land patches are not Travel geography or publication
data. An eclipse city window, asymmetric cathedral ribs, and a circuit-pattern
rug frame the midnight-indigo workshop. A suspended mechanical bat is purely
decorative: it glances toward the hovered, focused, or selected destination and
settles, with no additional destination, hit target, AI, or idle loop. The draft remains
a local art review, not a production release.

Original geometry and UVs come from `scripts/room/author-gothic-room.py`, pinned
to **Blender 5.2.3 LTS**. Its editable source, packed original 512×512 material
atlas, exported source GLB, and provenance hashes live in
`assets/room/gothic-hardware/`, outside deployed assets. The atlas contains
procedural worn material patches, not provider artwork or downloaded imagery.
Vertex colors bake directional shading and warm/cool light pools. No live
lighting or post-processing is needed.

To edit and export:

1. Change the authoring script and `scripts/room/gothic-layout.json`; the latter
   owns placements, hit proxies, shell occluders, physical motion pivots, and
   the completed-object inventory.
2. Run `npm run room:author` with the pinned Blender available on PATH. This
   regenerates the editable `.blend`, source GLB, atlas, and provenance. Avoid
   hand-editing generated outputs; port reviewed Blender edits into the script.
3. Run `npm run room:assets`. glTF Transform batches/optimizes the source with
   Meshopt, strips PNG metadata, and writes the hashed deployable GLB plus its
   measured manifest. CI needs Node, not Blender: `room:assets:check` verifies
   source/provenance hashes and reproduces the optimized bytes offline.
4. Review desktop and Pocket views before replacing the posters.

`room-scene-layout.ts` adds the original code-authored music corner to this baked
base. `rig-room-model.ts` builds deterministic colored triangles for all seven
music devices; `RigRoomObject.tsx` renders them as one unlit mesh and one material
with a separate hit proxy. It requires no texture, inventory or provider preload.
Keep this explicit source distinction: never modify the generated manifest to
claim the new mesh exists inside the old GLB. The static directory supplements
the original poster with the music-corner illustration and semantic link.
`room-render-metrics.ts` measures the combined geometry (currently 14,415 triangles,
17 draws, two materials and eight hit proxies); the existing ceilings apply.

The decoded baked room contains 12,387 triangles, 16 draw calls, one material,
and one embedded atlas. Hard ceilings remain 20K triangles, 30 draws, 16
materials, and 350,000 GLB bytes. The decoder ships locally. The atlas plugin
validates PNG dimensions before decoding its embedded bytes directly, avoiding
blob-URL fetches without widening CSP. Decode failure falls back to the static
directory rather than silently presenting untextured white geometry.
Each object has a short selection response; animation invalidates only until settled.
The platter and globe rotate around their authored centers, music-player
buttons depress, the selected book advances, and screens briefly illuminate.
These are bounded, reversible responses, not idle loops or provider content.
It uses one Canvas, bounded rotation, explicit view
controls, no physics, no orbit controls, no zoom/pan/inertia, and no autoplay or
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
uses a normal perspective camera, three authored stops, visible Previous/Next/
Reset controls, and a semantic safe-area dock. It never downloads the desktop
fisheye module. Save-Data, reduced motion, forced colors, high zoom, failed
WebGL, sustained frame misses, or context loss keep the complete poster and
directory instead.

Pocket taps use same-object pointer down/up with a larger movement threshold;
swipes, multiple pointers, cancellation, rotation, and lost capture cannot open
an object. The dock remains the authoritative accessible interface.

Both Room canvases measure untransformed layout dimensions (`offsetSize`).
The hardware entrance and route-transition CSS may scale the presentation,
but must not resize a live WebGL drawing buffer. Actual viewport changes still
resize the renderer and update its camera; the DPR and asset budgets are unchanged.
The initial graphics probe follows the first contentful paint, so driver startup
cannot hold up the usable HTML/poster. Browsers without Paint Timing yield two
animation frames instead. This is automatic entry, not a timer or another doorway.

## Input and transitions

Mouse and pen may rotate or select. An eight-pixel threshold separates click
from drag, pointer down/up must resolve to the same hit target, and occluders win
nearest-hit resolution. Touch remains with the document and semantic controls.

Anime.js handles short acknowledgement, approach, match-cut, return, and screen
reveals. Transitions are cancellable; route state wins over animation state.
Reduced motion applies final state immediately. The parked room and live status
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
