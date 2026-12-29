# Codebase tour

This repository is both a public portfolio and a small owner-operated publishing
system. A visitor sees server-rendered Work, Sources, Play, Travel, and optional
Simulation experiences. Behind those pages, a protected Studio curates public
records, refreshes personal-service snapshots, publishes Travel, and records the
approvals needed by the Simulation.

The useful mental model is **one public application with several deliberately
separate state machines**:

- canonical portfolio content is generated and sanitized before deployment;
- editorial publication selects and qualifies that content in D1, with a
  verified KV fallback;
- Play connector snapshots are fetched only after an explicit owner action;
- Travel is an owner-authored D1/KV/R2 publication, not a connector; and
- Simulation sessions, budgets, and approvals are bounded D1 state, separate
  from both editorial publication and Play collection storage.

The boundaries matter more than any individual framework. They keep public
reads pure, owner actions auditable, rich media optional, and every hosted
environment isolated.

## System context

The deployed application is a Vinext build running inside one Cloudflare
Worker. The Worker is the security and environment boundary; the App Router is
the page and API boundary; D1, KV, R2, Images, provider APIs, and AI Gateway have
distinct responsibilities.

```mermaid
flowchart LR
  visitor["Visitor browser"] --> edge["Cloudflare edge"]
  owner["Owner browser"] --> access["Cloudflare Access"] --> edge
  edge --> worker["Vinext Cloudflare Worker"]
  worker --> app["App Router: SSR pages and APIs"]
  worker --> assets["Static asset binding"]
  worker -. "site optimization and Travel transforms" .-> images["Images processing binding"]
  app --> d1["D1: editorial, connectors, Travel, Simulation"]
  app --> kv["KV: verified publication fallbacks"]
  app -. "when Travel is configured" .-> r2["Private R2: temporary uploads and stripped Travel media"]
  app -. "explicit Studio refresh only" .-> providers["Personal-service APIs"]
  oauth["OAuth providers"] -->|"public callback with bound state"| edge
  app -. "bounded live Simulation turn only" .-> gateway["Tier-isolated AI Gateway"]
  repo["Reviewed Git content and copy"] --> build["Validated immutable build"] --> worker
```

The single-Worker shape keeps deployment and observability compact. It also
means middleware is part of the product architecture: a page that works in a
local framework server has not yet proved its production origin, Access, CSP,
rate-limit, cache, or deployment-tier behavior.

D1 is the authoritative runtime store for structured mutable state. KV contains
only verified editorial and Travel publication fallbacks; connector snapshots
and Simulation sessions are not replicated there. Private R2 is used only for
Travel media and is never exposed as a public bucket. Images performs
transformations but owns no durable record or publication state.

## Request lifecycle

Optional visitor measurement uses its own early Worker route. It accepts a
closed payload of public page groups, source labels, action names and bounded
numbers. Local consent and Global Privacy Control decide whether the browser
can send. A production-only binding writes accepted events while the owner has
measurement enabled. Preview, private routes and filtered views are outside
this boundary; report queries live in the [observability runbook](../operations/observability.md).

`worker/index.ts` wraps every application request before it reaches Vinext. The
order is intentional: reject untrusted shape and environment mistakes before
parsing a write or invoking application code.

```mermaid
flowchart TD
  request["Incoming request"] --> path["Canonicalize and validate pathname"]
  path --> origin["Enforce expected origin and deployment tier"]
  origin --> shape["Reject unsupported actions, methods, and malformed Work queries"]
  shape --> auth["Verify Access when the route or tier requires it"]
  auth --> preview["Apply read-only preview boundary"]
  preview --> lookup["Portfolio context only — limit and validate selector, verify current D1"]
  lookup --> response
  preview --> setup["Check required rate-limit bindings and attach the CSP nonce"]
  setup --> discogs["Apply Discogs public-read and filtered Work throttles"]
  discogs --> publication["Check publication availability for content-backed public pages"]
  publication --> early["Apply OAuth, promotion, and Simulation throttles"]
  early --> body["Bound JSON; precheck and preserve the Travel upload stream"]
  body --> late["Apply owner-write, artwork, and Travel-media throttles"]
  late --> route["Vinext App Router or image optimization"]
  route --> response["Attach CSP, cache, robot, release, and correlation headers"]
  response --> client["Sanitized response"]
  path -. "invalid" .-> reject["Fail closed"]
  origin -. "mismatch" .-> reject
  shape -. "invalid" .-> reject
  auth -. "denied" .-> reject
  setup -. "missing" .-> reject
  discogs -. "limited" .-> reject
  publication -. "unavailable" .-> reject
  early -. "limited" .-> reject
  body -. "invalid" .-> reject
  late -. "limited" .-> reject
  reject --> response
```

The header links to the server-rendered business card at `/card`. Its local
QR image, web address and contact download work with JavaScript disabled.
Native sharing and clipboard actions use the public homepage even in a preview.
The download at `/card/anish-shah.vcf` includes the public profile name, site,
LinkedIn and GitHub. Both routes stay outside site measurement and the sitemap.

The [portfolio context reader](./portfolio-context.md) terminates in the Worker
after origin, Access and preview checks. It has its own rate and JSON limits.
It projects one request from the current publication without contacting any
consumer, fetching evidence links or persisting a second index.

Each Worker version serves only the hashed files of its own build, so a page
saved or opened before a release can name files that are gone. Public HTML is
sent with `private, no-cache`: a browser may keep a copy for Back, but checks
for the current page on every visit. A leftover page that still misses a file
reloads once. If the file is still missing, the server-rendered page stays.
`lib/release-refresh.ts` owns both scripts involved. The root layout runs one
after the page's stylesheets, and `worker/retired-scripts.ts` answers requests
for removed scripts with the other.

After the preview boundary accepts a synthetic read, preview skips the hosted
rate-limit binding checks and throttles shown later in the main path. The
boundary has already rejected writes, Studio, OAuth, and promotion import.

Important consequences:

- preview deployments are authenticated, globally noindexed, fixture-only,
  and read-only;
- owner JSON writes are same-origin, authenticated, allowlisted, bounded, and
  returned with private no-store headers;
- Travel uploads are streamed through a separate bounded media path instead of
  being buffered as JSON;
- Play and Simulation HTML is private/no-store because it may contain
  publication-gated state; and
- unhandled failures become a redacted service response rather than exposing
  request or provider details.

The scheduled handler is a maintenance path, not a synchronization path. It
runs connector, Simulation, and Travel retention in sequence. It never calls a
provider collection API.

## Content and state

The repository distinguishes facts, presentation, publication, and recovery.
That distinction prevents a convenient editing surface from quietly becoming a
new source of truth.

```mermaid
flowchart LR
  private["Owner-held source observations"] --> generator["Deterministic content pipeline"]
  curation["Reviewed curation and presentation inputs"] --> generator
  generator --> public["Generated sanitized public bundle"]
  public --> base["Canonical facts, IDs, evidence, metrics, and structure"]
  presentation["Reviewed Home, career, speaker, and organization manifests"] --> base
  copy["Git copy deck"] --> copygen["Strict parser and generated typed copy"] --> base
  base --> seed["Sanitized D1 public records"]
  studio["Protected Studio editorial decisions"] --> seed
  seed --> snapshot["Immutable D1 publication snapshot"]
  snapshot --> view["Server-rendered public view"]
  snapshot --> fallback["Versioned verified KV fallback"] --> view
```

Authority is field-specific:

1. The sanitized canonical bundle owns facts, stable IDs, routes, relations,
   evidence, metrics, and structure.
2. Reviewed presentation manifests own narrow protected mappings. In
   particular, `home-overview.v2.json` binds three equal-weight signals to
   exact metric IDs and short signal explanations and binds four work types to original code-native illustrations. The career and speaker manifests separately own
   About chronology structure and speaker Work-filter destinations.
3. Published D1 state owns allowlisted visibility, ordering, featured state,
   caveats, and metric wording.
4. `content/copy/**` owns only declared page and WorkGroup presentation fields.

Work detail notes are bounded optional arrays generated from reviewed plain-text
contribution, impact, and skills fields. They do not extend the canonical schema
or public API. `metric-history.v1.json` selects collapsed historical observations;
Sources still renders each original definition, unit-bearing label, date, and
evidence link exactly once. Compact Home disclosures link into that authority.

`content/public/anish-content.public.v1.json` is generated deployable content;
it is never an editing surface. Raw inputs and `content/private` stay outside
public output. `CONTENT_VERSION` identifies canonical data, while
`COPY_VERSION` identifies the reviewed copy contract, sources, parser, Home
signal/overview manifest, and speaker-profile manifest. Those manifests are also
inventoried in the public content attestation; they are not freelancer copy
surfaces. Studio's owner-only copy report enumerates every page deck path and
review class plus the retained D1 WorkGroup wording that Git copy supersedes.

Reviewed portfolio additions enter through
`content/curation/portfolio-updates.v1.json`, not edits to the four immutable
source files. `scripts/content/updates.mjs` checks additive identities, explicit
date bases, optional public artifacts, and dated aggregate observations before
normalization. Internal contributions expose only approved descriptions and a
method note; no private repository link is needed to render an honest project
page. Active metric replacements preserve the historical owner observations.
An owner review date does not become a publication date or measurement cutoff.

At runtime, `lib/server/public-content.ts` applies the Git-owned copy fields to
the sanitized base and resolves the active D1 publication. The selector
validates snapshot shape, base content version, record identity, public
projection, and content hash before rendering. Hosted public mode fails closed
when neither D1 nor the verified KV fallback can supply a valid publication.

`publication-request-context.ts` shares that resolution promise across the
availability check, metadata, and SSR in one GET/HEAD request. Store identities
and fail-closed policy are part of its key; nothing survives into another request
or environment. Snapshot merging uses indexed record lookups. About participates
in the availability boundary, and sitemap generation is explicitly dynamic so
the next request reflects newly hidden work. Neither HTML nor publication state
gets a cross-request cache.

Filtered Work requests have a dedicated 120/minute salted-client limit. Query
size and pagination are checked before publication access; out-of-range pages
return 404 rather than repeatedly rendering the last page. Generated filter
links use a stable parameter order. The production configuration and release
guard both require a 5,000 ms Worker CPU ceiling.

Home and About share one Person definition and identity ID. Project artifacts
are citations, not identity-equivalent `sameAs` links. The sitemap lists visible
canonical pages without fabricated modification dates. Robots rules discourage
expensive facet combinations while permitting work-type entry points and their
pagination; they do not replace request throttling or authorization.

Metadata resolves into the initial HTML head for every visitor, using the
supported `htmlLimitedBots: /.*/` setting to disable metadata streaming. This
avoids body-only canonical/social tags and does not special-case audit tools or
trust crawler identities. The same request-scoped publication promise supplies
metadata and page content.

## Guitar collection and build plan

`/play/rig` is a semantic, server-rendered route linked from the Play directory.
It reads reviewed Git-owned gear and program manifests through `lib/gear-model.ts`;
public explanations remain in the Play copy deck. Bounded GET selections choose a
deck, preset, bank, guitar, setup and inspected gear without JavaScript or external
requests. The lift-deck `RigScene.tsx` illustration and its readout share one projection from
`lib/rig-scene.ts`: active pedals, visible gear, the selected audio route and separate
control connections. Inspection leaves the route visible. Inventory, wiring and
downloads stay in native disclosures with legacy gear anchors. Its static JSON
feed and Equipboard checklist are generated from those same inputs and checked for
drift. `lib/gear-reconciliation.ts` compares an owner-reviewed Equipboard snapshot
with the manifest and missing-catalog plan. The CLI stages an ignored report; it
never overwrites ownership or publishes remote data. There is no authenticated
Equipboard integration or automatic synchronization. Planned positions do not imply
ownership. Installed pickups stay in the instrument record, not a separate asset.
See the [rig runbook](../../components/play/rig/README.md) for authoring and privacy.
The `rig` object now shares room navigation, focus and return behavior. Its typed
device contract joins illustrations and actions to inventory by stable ID. The
public gear feed exposes these references without duplicating ownership facts.

## Play as progressive enhancement

My Room 2001 is a semantic route system first and a 3D room second. A
dependency-free contract defines eight objects and derives their route, focus,
mesh, and smoke-test identities. Executable imports remain literal closed maps,
so URL or provider data never becomes an import specifier.

```mermaid
flowchart TD
  play["GET /play"] --> directory["Server-rendered eight-object directory"]
  directory --> direct["Semantic /play/object route"]
  direct --> connector["One connector-backed screen"]
  direct --> travel["Travel atlas and trip routes"]
  direct --> rig["Reviewed gear and music corner"]
  play --> intent["Play navigation is room intent"]
  intent --> capability["Capability, accessibility, and data-saving checks"]
  capability --> room["Lazy desktop or Pocket R3F room"]
  room --> select["Select a labeled object"] --> direct
  capability -. "unsupported or declined" .-> directory
  direct -. "no JavaScript or WebGL" .-> semantic["Complete semantic HTML experience"]
```

The eight objects are Watch, Read, Listen, Collect, Play, Move, Travel, and Rig.

The three rooftop positions sit outside the eight object routes.
`lib/play-side-projects.ts` maps 13 projects to 15 studies, eight directory
groups and five sets of three lights. `lib/play-project-copy.ts`
reads the Play deck. `RoomProjects.tsx` handles selection and focus.
`components/play/rooftops` renders one example in the room, at
`/play/projects/<study>`, or through an existing directory bookmark.
`/play/projects` starts with the tower’s first three lights. `lib/play-project-order.ts`
sorts the rest by the last substantive demo change, using tower order for ties.
The static directory keeps its subject groups.
The [agent reader](portfolio-context.md) exposes nine approved primary studies.
The lazy `sky-signal.ts` maps choices to the room’s window lights.
Each study owns its heading, introduction and controls. `RooftopStudy.tsx`
keeps route navigation and the room signal shared across all 15 studies.
`PracticeTools.tsx` shows Garmin simulator screens and a Home Pi demo.
`Station.tsx` pairs subtitles with a Japanese exercise. `Guitar.tsx`
uses separate audio fixtures for chord shapes and a rhythm tab.
`FieldScenes.tsx` illustrates the Cedar Trace and Ridgeway models.
`Commander.tsx` and `Tabletop.tsx` hold the miniature deck and two-player
symbol game. `Vex.tsx` pairs pedal
renders with the firmware screens. Its drag control uses 24 projections.
Reabd’s screening room shares one native player across five
films and preserves direct file links without JavaScript.
Cloudflare sends static files in full, so only these five MP4 paths run
through `worker/reabd-media.ts`. The Worker fetches the original file from
`ASSETS` without visitor headers and streams the requested bytes. Posters
and unrelated assets keep normal static delivery.
FlowBlock uses three offline planner results to compare the operator’s path
with the camera’s. Its take review has a separate synthetic timing sample.
Etch compares either lettering style to the same grayscale source.
The PSP menu receives summary data and a static render of the original
model. Only the standalone PSP page imports the filename-free catalog through
`lib/server/play-archive.ts`. Room entry never fetches project media or calls
a project service. See [My Room, 2001](my-room-2001.md) for sample provenance.

Room's renderer-free capability gate uses a bounded first-party worker for its
WebGL2 probe, with a legacy DOM-canvas fallback. This keeps graphics-driver
initialization out of the main-thread eligibility check; errors retain the
semantic directory. A successful probe keeps its 1×1 context alive until the
Room reports a stable draw: tearing it down first can block the new context on
Linux. The parent releases it on handoff, cancellation, failure, or a twelve-second
wall-clock limit. The probe reply itself still has a three-second deadline.
The first six pair one literal room screen with one server adapter. Travel owns
its concrete route because atlas queries, trip pages, fixtures, and metadata
have a different contract. Rig likewise owns a concrete, local-data route.
Connector IDs are derived by source kind. `/play` itself performs no connector,
Travel or inventory data read and does not preload provider, geography, or media data. Capable visits
load the room after the poster and illustrated semantic links render. Entry and
renderer share one capability check; only confirmed probe verdicts are cached.
The twelve-second startup deadline counts foreground time. An explicit retry
refreshes failed first-party renderer preloads before opening a fresh document,
with no automatic reload. The links stay
usable until the scene reports stable frames; readiness, not module mounting,
transfers focus and makes the overview inert. `?view=directory`
opts out; exiting the room sets that state rather than immediately reopening it.

`room-screens/ObjectScreen.tsx` supplies the shared hardware frame and navigation;
the existing thin wrappers retain their provider isolation. Rig reuses the same
shared navigation around its workbench. Collection posters,
books, cartridges, and record sleeves use native `TactileDisclosure` details,
with a short Anime.js spring layered over selectable, server-rendered content.
Filtering stays in GET links/forms, not in a second 3D browsing runtime. Listen
keeps its single-owner needle and playback consent; Move and Travel retain their
existing provider and geographic boundaries.

Room routing/history, focus restoration, and bounded transitions live in
separate room-platform modules. The seven visual props share one checked-in
GLB optimized by `scripts/room/build-diorama.mjs` from the pinned, original
Blender source under `assets/room/gothic-hardware/`. Build-time vertex lighting,
one embedded material atlas, glTF Transform, and the bundled Meshopt decoder
avoid runtime lighting and third-party asset services. The generated manifest
records geometry budgets, atlas dimensions/hash, source provenance, hit proxies,
physical motion pivots, and the seven completed props. The atlas is decoded from embedded
bytes without adding blob or remote image sources. The production script policy
permits `wasm-unsafe-eval` for the bundled Meshopt decoder, while JavaScript
`eval`/`Function` and unnonced inline scripts remain blocked. This document-level
policy also covers Home-to-Play client navigation. Executable object maps stay
literal and parity-tested.

`room-scene-layout.ts` composes that baked base with the code-authored music corner.
Its two guitar silhouettes, board, amps, recorder and controller are one unlit mesh
with one material. Pointer hits use the visible hardware instead of a solid box,
so the gaps don't block the Music player. The rig does not load the gear manifest
into the room. Combined scene metrics include both representations, while the generated
asset manifest and its provenance remain specific to the GLB bytes.

Three.js/R3F is restricted to the intent-gated room and Travel globe. The
Canvas is decorative; direct links, focus, browser Back, Escape, and semantic
controls remain authoritative. A coarse pointer does not by itself force the
static experience: a device not admitted to the desktop tier can still enter
the touch-oriented Pocket Room when it clears the independent size,
reduced-motion, forced-colors, Save-Data, zoom, visibility, and WebGL checks.
Context loss still returns the experience to its semantic fallback.
The live scene fills the available view; camera fitting and bounded zoom
share the render and pointer projection while the drawing buffer keeps its own
budget. Illustrated object shortcuts and angle/sound controls open on demand.
Back restores the camera and the Objects control, not a permanently visible dock.
There is no alternate Classic mode; only bounded legacy query redirects remain.

## Repository map

| Path | Owns | Boundary to preserve |
| --- | --- | --- |
| `app/**` | App Router pages, metadata, route composition, thin API exports | Keep route files thin and server-render semantic foundations |
| `app/play/**` | Play overview, six connector routes, Travel, and guitar rig | `/play` reads no collections; each direct route loads one source |
| `app/simulation/**` | Simulation route gate and server-rendered campaign foundation | Disabled and coming-soon modes must not initialize campaign state |
| `app/studio/**` | Owner operational UI, composed connector lifecycle, and Travel Desk | Connector rows expose one next action; Git copy is read-only and mutations use protected APIs |
| `app/api/studio/**` | Canonical owner reads and writes | Same-origin, Access, owner allowlist, bounded exact validation |
| `app/api/connectors/**` | Public reads, exact OAuth callbacks, compatibility redirects | No new owner mutation authority and no collection fetch on read |
| `components/**` | Public UI, Play screens, room, Travel, Simulation, shared audio | Rich runtimes stay scoped, lazy, accessible, and nonessential |
| `lib/server/connectors/**` | Credentials, OAuth, provider clients, locks, snapshots, projectors | Explicit owner refresh is the only collection-fetch authority |
| `lib/server/travel/**` | Travel policy, drafts, projection, publication, media, retention | Travel remains separate from connectors and exact locations stay private |
| `lib/server/simulation/**` | Campaign policy, sessions, budgets, approvals, grounding, Gateway | Facts are server-owned; raw visitor/model text is never persisted |
| `lib/server/public-content*` | Publication selection, validation, and fallback | Checked-in content is not an automatic hosted fallback |
| `worker/**` | Origin/tier boundary, Access, security headers, limits, observability, cron | Security behavior belongs here, not only in route handlers |
| `content/**` | Generated public data, reviewed curation, copy, presentation manifests | Never hand-edit generated or private artifacts |
| `drizzle/**` | Ordered D1 schema history | Migrations are additive and immutable after application |
| `scripts/**` | Generation, validation, evidence receipts, environment plans, release controls | Local evidence is ignored and self-digested; hosted mutation stays explicit and exact-SHA guarded |
| `tests/**` | Content, backend/security, rendered, environment, and browser contracts | Test public purity and failure behavior, not just success paths |

The main public route groups are deliberately conventional: Home, About, Work
and its detail pages, Sources, Privacy, Play and its objects, Travel trip pages,
and the gated Simulation. About combines Git-owned biography and reusable
speaker prose with a reviewed professional chronology;
Home remains the canonical `Person` identity and About references that identity
through `ProfilePage` structured data. Studio is a separate owner plane, even
though it ships in the same application.

Home presents one original SVG/HTML overview of four equally prominent work
kinds, followed by the equal-weight signal circuit. Software & tools, Courses &
labs, Research & writing, and Talks & programs link directly to the existing
bucket-filtered archive. Home has no project counts or topic rails; signal
geometry is never scaled by value.

Work keeps Search and Topic visible, with Work type and Format on demand.
Calendar year headings filter the existing scope; mobile year pagers only change
which column is visible. The calendar, overview, search, and organizations all
lead to one conditional, flat Project index. Existing query IDs remain stable.
A project page lists each session once and keeps sources, materials, and related
work in closed disclosures. Older session links still land on that session.
About keeps the introduction, four teaching topics, and chronology visible, with
the reusable speaker bio in a native disclosure. Copy and contact actions remain
visible, and the speaker anchor expands the bio after hydration.

The organization resolver remains a reviewed presentation layer rather than a
relationship inference engine: hidden or empty work is removed before counts
and links render, and unsupported brand artwork falls back to visible text.

## Connector boundary

Five collection providers use the generic connector repository:
MyAnimeList, Hardcover, Spotify, Discogs, and Steam. Strava stores a validated
public profile and optional official embed in a separate module; it is not a
generic collection snapshot.

The collection lifecycle is:

1. An owner-only `StudioConnectorView` composes connection, authorization,
   permission, saved snapshot, provider publication choice, and recovery state.
   It selects one next action without contacting the provider.
2. The owner connects the provider. OAuth completion or credential save stores
   access only; it does not fetch a collection.
3. **Allow public use** records one encrypted provider-bound reference, approval
   date, and optional expiry. The server fixes both required scopes; they are
   not owner-selectable switches.
4. The owner explicitly chooses **Sync**, **Sync and publish**, or **Refresh
   now**, or **Refresh all**, which sends the same request for each connected
   collection in turn. The server acquires a provider-scoped D1 lock, decrypts
   the current credential generation, and makes one bounded provider attempt.
5. Provider code reduces the response to an exact public payload, and central
   policy validates it. `refresh-guard.ts` then compares it with the live copy.
   A different account or a large loss is held, and nothing is saved until the
   owner accepts it. Otherwise D1 atomically stores a ready snapshot and audit
   record. Failure leaves the active pointer unchanged.
6. Spotify and Discogs then require their independent, content-specific
   publication acknowledgement. MyAnimeList, Hardcover, and Steam can publish
   as part of the successful first sync.
7. Public APIs and Play screens read only the stored snapshot, project bounded
   pagination or gallery state, and apply the provider publication choice plus
   permission gate.

```mermaid
flowchart LR
  connect["Connect"] --> permission["Allow public use"]
  permission --> sync["Owner-triggered sync"]
  sync --> validate["Normalize and validate"]
  validate --> snapshot["Last-known-good snapshot"]
  snapshot --> choice["Provider display choice"]
  permission --> gate["Permission gate"]
  choice --> gate
  gate --> public["Public Play read"]
  validate -. "failure preserves pointer" .-> snapshot
```

Non-manual trigger values remain parseable only for historical database
compatibility; the refresh service rejects them at runtime. Public reads,
OAuth callbacks, credential saves, and scheduled maintenance are pure with
respect to provider collections. Failed attempts keep the last-known-good
snapshot. A Steam reply with no games is held like any other large loss. The
library is withheld only when the owner accepts that, or when nothing was saved
before.

D1 keeps the current snapshot and the one before it. `repository-undo.ts`
returns to the earlier one without contacting the provider. Signing in again or
replacing a credential changes the credential generation, which ends work in
flight, and leaves the live collection and its permission in place.

Configured providers begin in technical `report_only` mode so deployment cannot
silently hide existing collections. Studio presents this rollout as one compact
**Finish permission setup** step: it lists only configured providers still
missing a valid record and enables the single confirmation only when all are
ready. The server atomically advances to `required`; the banner then disappears
and future permission work stays inside its provider row. A connection with
nothing saved, or one the owner switches to another account, requires permission
immediately, even before that one-time transition.

Routine Studio language intentionally hides `report_only`, `required`, and the
fixed `public_display` plus `retain_last_known_good` scopes. Those remain server
policy and storage truth. In required mode, missing, disabled, or expired
permission withholds public display without deleting the private snapshot.
**Make private** preserves the connection and snapshot; **Restore public
access** reenables an unexpired stored record; **Renew permission** updates its
dates and optionally its encrypted reference. Destructive **Disconnect** deletes
provider state.

Accepted connector snapshots do not age out. Their actual update time and stale
state remain visible as **Saved snapshot** until replacement, explicit
unpublish, disconnect, an accepted account switch, or a Steam library the owner
chose to hide. Callback details, provider documentation, diagnostics, fallback
embeds, undo, credential replacement, unpublish, and disconnect live under
**Advanced / recovery** so they do not compete with the row's primary action.

Strava follows the same permission gate but not the generic collection path. A
Studio save validates and stores the public profile and optional official feed;
**Verify now** is a separate owner-triggered frameability check. Public reads
never recheck Strava remotely, and verification is not required to retain its
profile-link fallback.

The `lib/server/strava-config.ts` facade keeps its callers stable while
`lib/server/strava/` separates parsing, framing-policy evaluation, bounded
verification, persistence, and exact public projection. Only save/Verify calls
the provider. Owner diagnostics describe headers, not visual success; the
consent-gated browser path remains the final feed check.

This design favors privacy, predictable provider load, and inspectable owner
intent over minute-by-minute freshness. It also makes stale and unavailable
states part of the public contract rather than errors to hide.

## Travel boundary

Postcard Planet is authored publication state:

- D1 stores trip, place, photo, upload, publication, and cleanup records.
- KV stores only versioned sanitized publication fallback envelopes.
- A private, tier-specific R2 bucket briefly stores raw upload candidates and
  stores stripped WebP masters and derived variants.
- Cloudflare Images performs orientation, scaling, and metadata removal.
- `TRAVEL_ATLAS_MODE` gates route availability without itself publishing data.

Travel Desk issues a short-lived one-time upload transaction tied to a trip
revision. The streamed upload is bounded and inspected before Images produces a
metadata-free master. Exact GPS and original filenames remain browser-local
review suggestions; public places are owner-selected coarse geography.

Publishing replaces one trip inside the complete atlas projection, validates
the whole result, hashes it, stages the fallback, and compare-and-swaps the D1
active pointer and trip revision. Planned and current trips are limited to
month-level country/region geography and no photos. Completed trips may include
reviewed photos and owner-approved approximate-city points.

Images is a processing binding, not a source of record or publication state.
General site-image optimization can return its result directly; Travel writes
validated processed masters and derivatives to private R2. Public media uses
an opaque photo ID, a closed size variant, and a digest. The
endpoint verifies the photo and digest against the current D1 publication
*before* looking up an R2 master or derivative. Thus KV may preserve atlas text
during a D1 incident, but it cannot preserve access to an unpublished image.

The globe is optional, route-local enhancement over a complete semantic
country/region/trip hierarchy. See [Postcard Planet travel atlas](../travel-atlas.md)
for media and geography details.

## Simulation boundary

The Simulation has three exact experience modes: `disabled`, `coming-soon`,
and `campaign-v1`. These are configuration contracts, not statements about
which mode any hosted environment currently serves.

The v2.2 preview, staging, and production candidate selects `disabled` with
`authored-only`. In that mode Play renders no ingress, the sitemap omits the
route, `/simulation` and its public APIs return 404, and Play loads no
Simulation client chunk. The source and protected owner state remain dormant
for a separately reviewed future activation.

In the complete campaign:

- the server resolves a checked-in encounter manifest against the active
  sanitized publication;
- XState owns campaign transitions, while the React controller owns request
  queuing, cancellation, and browser lifecycle;
- Tactical mode stays semantic React UI;
- Phaser is imported only after Action mode is selected;
- Tone/Web Audio is imported and started only after an explicit `SOUND ON`
  gesture; and
- the no-JavaScript dossier and evidence remain readable without game code.

A session cookie contains a random opaque token; D1 stores only its HMAC,
revision, allowlisted state, bounded counters, request IDs, a short generation
lease, expiry, and an exact-validated response projection for idempotency. Raw
optional visitor text, prompts, and raw provider responses remain in memory and
never enter D1, KV, audit records, logs, analytics, or session storage.

Each turn validates the action and optional text, reserves the expected session
revision, resolves facts from the active publication, checks any owner-only
provider approval, applies per-session and daily budgets, and optionally calls
an environment-specific AI Gateway. Model output can select only allowlisted
IDs and enums; trusted fact cards are rendered from server-owned data. Timeout,
provider failure, budget exhaustion, missing approval, or invalid output uses
the complete authored fallback.

This design spends more code on validation and fallback than on prompting. The
tradeoff is deliberate: generated prose may add texture, but it cannot become a
new factual authority. See [Meet Me: 4N1SH simulation](./meet-me-simulation.md)
for the complete session and transport contract.

## Environment isolation

The same source has five operational contexts, but their data and authority do
not flow into one another. This table states the required and allowed tier
contract; it does not report which optional feature mode is live.

| Context | Purpose | State and network boundary |
| --- | --- | --- |
| Local | Development and owner setup | Loopback, local D1 and local-only configuration; no hosted identity assumptions |
| PR preview | Review code and presentation safely | Access-protected synthetic fixtures; no D1, KV, R2, Studio, OAuth, provider calls, Gateway, secrets, or cron |
| Staging | Validate the real hosted shape | Must use dedicated Worker, D1, KV, R2, Images, rate limits, Access, provider registrations, and Gateway resources; globally noindexed |
| Production | Serve the owner-controlled public site | Must use separate production resources and Access-protected owner surfaces; exact-SHA release guard |
| Private Sites reference | Recovery and visual reference | Private and isolated; never a public proxy or production rollback target |

Feature modes are generated into each environment's exact configuration. They
must not be inferred from another tier or copied with its data. Local and hosted
D1, KV, R2 objects, encryption keys, OAuth material, connector snapshots,
Simulation approvals, and Gateway coordinates remain isolated.

The cost is duplicated setup and more explicit release evidence. The benefit is
that preview convenience, staging tests, and local experimentation cannot
silently become a path into public state.

## Release path

CI first classifies a change so focused work does not always pay for every
browser and deployment check. Content, connectors, Room, Travel, Simulation,
Worker security, migrations, docs, and release code each select their own
bounded gates; cross-domain changes use the full validation path.

Release browser selection compares the last deployed SHA with the complete
candidate and its feature modes. Unknown paths select full applicable coverage.
One synthetic Worker serves two isolated Chromium workers; object-screen
behavior has one test owner rather than duplicate Room and public-page checks.
Successful bundle/rendered receipts are reusable only with matching artifact,
configuration, suite-input and runtime identities. `release:resume` collects
workflow results and prepares local artifacts/plans; it cannot promote traffic.

A production candidate has a stronger contract:

1. Pin a clean pushed `release/<semver>` commit.
2. Require exact-SHA evidence from Validate, Gitleaks, CodeQL, and Browser
   Quality. Four GitHub workflow runs are the default. When hosted minutes or
   artifact storage are unavailable, an explicitly confirmed owner-local mode
   runs Validate, Gitleaks, and Browser Quality directly and binds them in one
   self-digested receipt; the pinned CodeQL action still runs on a disposable
   AMD64 owner runner. Its Validate gate builds once, adds the reviewed
   non-secret production configuration, and freezes the final artifact before
   Gitleaks and Browser Quality.
3. Build or retrieve one hashed immutable deployable artifact and reuse those
   exact bytes for rendered, browser, bundle, planning, and release checks. In
   owner-local mode the receipt, artifact manifest, clean pushed ref, and
   commit SHA are reverified at every guarded release boundary.
4. Generate an environment plan that verifies resource isolation, additive
   migrations, versions, feature-mode values, and the prior Worker checkpoint.
5. Stage the candidate without immediately replacing the prior version, apply
   only the reviewed staging train, bootstrap bounded maintenance when needed,
   and record a guarded checkpoint.
6. Run the registry-derived smoke set against the exact candidate.
7. Treat any production promotion as a separate, explicitly authorized action.

Release records include `RELEASE_VERSION`, `CONTENT_VERSION`, `COPY_VERSION`,
`TRAVEL_ATLAS_MODE`, `SIMULATION_EXPERIENCE_MODE`, and `SIMULATION_AI_MODE`.
They also identify the evidence mode; owner-local records include the safe
receipt digest rather than invented workflow URLs for checks that did not run
on GitHub.
Worker rollback and D1 restoration are separate decisions: code can be
re-promoted without assuming database state should move backward.

Scheduled retention is intentionally modest, but it is sequential. An early
cleanup exception ends that invocation before later cleanup runs, so sanitized
health, maintenance heartbeats, staging checkpoints, and retry on the next
schedule are part of operational confidence.

## Architectural tradeoffs

| Decision | What it buys | What it costs |
| --- | --- | --- |
| One Worker for pages, APIs, middleware, and maintenance | Small deployment surface and one policy boundary | Shared failure domain and careful bundle isolation |
| Semantic SSR before Canvas/WebGL | Indexable, accessible, no-JavaScript-complete experiences | Rich runtimes must duplicate some visible state and synchronization |
| Closed registries for Play screens and adapters | Route/source isolation and parity tests | Adding an object requires coordinated explicit changes |
| Manual-only connector synchronization | Clear consent, bounded provider load, stable snapshots | Public data can be stale between owner refreshes |
| D1 authority plus verified KV fallback | Durable editorial reads during a D1 incident | Version, hash, pointer, and cleanup protocols must stay aligned |
| D1-only authorization for Travel media | Immediate unpublish and no stale-KV media leak | Media availability intentionally fails closed during D1 loss |
| Strict Simulation grounding and authored fallback | Generated prose cannot invent public facts or block the campaign | More server policy and less open-ended model behavior |
| Fully isolated hosted tiers | Strong privacy and meaningful staging evidence | Duplicate resources, registrations, and operational setup |

## Where to go deeper

- [Architecture overview](./overview.md) describes the deployment and storage
  model at a higher level.
- [Content and state](./content-and-state.md) details publication ownership and
  migration discipline.
- [Postcard Planet travel atlas](../travel-atlas.md) covers Travel geography,
  media processing, and fallback behavior.
- [Meet Me: 4N1SH simulation](./meet-me-simulation.md) covers campaign,
  session, grounding, and AI transport policy.

When tracing a change, start at the authority listed in the repository map,
follow its public projector into a route, and then find the corresponding
failure-path test. That path is usually more informative than starting from a
rendered component and working backward.
