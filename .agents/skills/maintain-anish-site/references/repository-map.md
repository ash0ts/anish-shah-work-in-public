# Repository Map

Work presentation notes are generated from bounded `work-done-*`, `impact-*`,
and `skill-*` copy fields. `lib/metric-history.ts` resolves the reviewed history
manifest for Work and Sources; never infer a new unit or replace an old metric
to simplify its presentation. `components/SupportingDisclosureBehavior.tsx`
opens nested supporting disclosures for deep links without owning their content.

Paths are relative to the repository root.

This reference is the agent-facing ownership and risk map. The demonstrative,
human-readable architecture narrative lives in
`docs/architecture/codebase-tour.md`; update both when a subsystem boundary,
request path, durable store, or progressive-enhancement boundary changes.

## Runtime Ownership

- `app/`: Next/Vinext public routes and server-rendered foundations.
- `app/about/**`: Git-owned introduction, four teaching topics with the reusable speaker profile, then a reviewed career chronology. The career and speaker manifests own IDs and destinations; the sanitized profile owns LinkedIn.
- `app/card/**` renders the business card and public vCard. The site copy deck
  owns labels. Use `PUBLIC_SITE_ORIGIN` for sharing. Verify that a scan of the
  rendered `public/assets/card/portfolio.svg` opens the clean homepage on both
  desktop and mobile before updating the asset digest in `tests/about-page.test.mjs`.
- `app/play/**`: My Room overview plus eight semantic object routes.
- `lib/play-side-projects.ts` maps 13 projects to 15 studies outside the eight
  object routes. The directory has eight subject groups. `app/play/projects/page.tsx`
  pins the tower’s first three lights. Update `STUDY_UPDATED_ON` in
  `lib/play-project-order.ts` for substantive demo changes. Other cards sort
  newest first with ties in tower order. `lib/play-project-copy.ts` reads
  the Play deck. `components/play/room-platform/RoomProjects.tsx` owns the
  controls and dialog. `components/play/room-3d/rooftop-layout.ts` aligns the
  tower and three active lights with keyboard targets.
- `components/play/rooftops/**` renders the selected study. Its lazy
  `sky-signal.ts` maps choices to window lights. `PracticeTools.tsx` uses local
  simulator screens for NaviWatch and a household illustration for Home Pi.
  `RooftopStudy.tsx` provides navigation for all 15 studies. Each owns its
  heading, content and native controls. Keep the `Station.tsx` dialogue,
  `Guitar.tsx` clips and `FieldScenes.tsx` plans aligned with their reviewed
  examples. Preserve the shared-card arithmetic and local two-player turn
  in `Commander.tsx` and `Tabletop.tsx`. Keep room signals tied to the displayed
  work, including the selected film and pedal view. `VexTurntable.tsx` uses static CAD
  projections with a native range control. Keep reviewed data in
  `content/presentation/play-*.v1.json` and media in `public/assets/play/projects`.
  Reabd’s five films share one native player with `preload="none"`. Preserve
  direct links without JavaScript and require a play action before fetching
  video. For any replacement, review public rights, metadata and the full cut
  before updating the exact byte counts and SHA-256 in `scripts/reabd-exports.mjs`
  under this skill. The 8 MiB scan limit remains for all other files.
  Keep the lengths in `Reabd.films.ts` in sync. Vite and the hosted config
  guards restrict Worker-first routing to the five exact MP4 paths.
  `worker/reabd-media.ts` streams seeks from `ASSETS` and declines prefetch.
  Verify 206 and exact bytes in the rendered suite and seek near the end
  in Chromium and WebKit before promotion.
  Keep FlowBlock path projections separate from the timed take. Review the
  extraction digest before importing changed geometry. The PSP room menu
  uses aggregate statistics and the credited static model render. Never
  expose filenames or item links. Only the standalone PSP page imports rows through
  `lib/server/play-archive.ts`. Run the After Dark and directory cases in
  `tests/browser/room-quality.spec.mjs` and the study tests in `test:content`.
- `app/play/rig`, `components/play/rig`, `lib/gear-model.ts`, and `content/play/gear.v1.json`: reviewed collection and revisioned board plan. Editorial text belongs to the Play copy deck. Keep ownership separate from placement. `scripts/gear` generates checked public JSON/TSV downloads; do not add private inventory fields or request-time Equipboard reads. The `rig` destination participates in the room contract with a local `gear-collection` source; connector IDs derive from source kind. `lib/gear-reconciliation.ts` and `scripts/gear/reconcile-equipboard.mjs` compare owner-reviewed snapshots without mutation. `content/play/equipboard-catalog.v1.json` gives every unmatched item a resolution. `lib/rig-scene.ts` owns bounded scene/guitar queries and audio routes; `RigScene.tsx` and `RigIllustrations.tsx` draw the music corner; `lib/rig-object-contract.ts` owns its seven device identities and actions. `room-3d/room-scene-layout.ts` explicitly maps the seven baked props plus the code-authored rig; `RigRoomObject.tsx` renders that merged unlit mesh without loading the inventory. See [gear collection workflow](gear-collection.md) and `components/play/rig/README.md`.
- `components/play/**`: object-screen shell and provider-specific Play UI.
  `room-screens/ObjectScreen.tsx` owns the shared frame and navigation;
  `TactileDisclosure.tsx` owns native item expansion and its optional spring.
  Keep provider requests in the existing stream components, and preserve GET
  filters, no-JavaScript details, and consent boundaries when changing these views.
- `components/play/room-3d/**`: intent-gated Room and Pocket Room R3F runtime.
  The bounded `room-capability.worker.ts` probes WebGL2 without a renderer or
  provider data. A successful probe stays live only until a stable scene, early
  exit, or the bounded handoff deadline; premature teardown can stall context
  creation. Preserve its timeout/termination and stale-result guards;
  capability failures keep the semantic directory.
- `components/play/room-platform/room-entry-policy.ts`, `room-history.ts`,
  `useRoomFocus.ts`, and `useRoomTransitions.ts`: direct-entry policy, history,
  focus, and transitions. Play navigation supplies intent; `?view=directory`
  explicitly opts out. Keep the original poster and semantic controls usable
  until stable-scene readiness, not merely runtime mounting. Do not insert a
  second loading poster or transfer focus before the controls become visible.
- `scripts/room/**` and `assets/room/gothic-hardware/**`: pinned Blender 5.2.3 LTS
  authoring, editable source, original embedded atlas, and optimized GLB output.
  Follow the author/export procedure in `docs/architecture/my-room-2001.md`.
  Keep provenance, decoded budgets, and `diorama.generated.json` synchronized.
  Do not ship the `.blend` or source atlas separately, relax CSP for a texture,
  raise Pocket limits, or turn the decorative room globe into a Travel-data
  consumer. Keep physical motion pivots in the layout and preserve bounded,
  reversible responses with no idle animation.
- `components/play/travel/**`: Postcard Planet semantic atlas and the only full-globe R3F boundary.
- `app/simulation/**` and `components/simulation/**`: semantic campaign shell, Tactical mode, and the narrowly scoped Action Canvas bridge.
- `app/studio/**`: owner-only operational interface. Connector rows consume a
  composed connection/permission/snapshot/publication view and expose one next
  action; Git-owned copy is shown read-only here. `connectors/refresh-request.ts`
  words every refresh result and plans **Refresh all**.
- `app/api/studio/**`: canonical owner read/write APIs.
- `components/measurement/**`, `worker/site-measurement.ts`: opt-in visitor
  events. Keep eligibility and the event shape closed; no URLs, raw referrers,
  cookies, IDs, private pages, or preview writes. Aggregates and the default
  pause belong to `docs/operations/observability.md`.
- `lib/work-discovery.ts`, `app/work/page.tsx`, and `app/sitemap.ts`: related Work
  links, bucket-only canonicals, and the canonical sitemap. Preserve search
  and filter noindex behavior, and use `docs/operations/search-discovery.md`.
- `app/api/connectors/**`: public reads, exact OAuth callbacks, and retained compatibility redirects—not new owner mutations.
- `lib/server/http/**`: thin, reusable authenticated request handlers.
- `worker/portfolio-context.ts` handles bounded, read-only JSON lookups at
  `/api/portfolio/context/v1`. Hosted reads require the current D1 publication.
  `lib/server/portfolio-context.ts` owns evidence checks and the explicit Play
  allowlist. Nine primary studies qualify. Keep Reabd, NaviWatch, PedalPartner
  and Home Pi at `null` pending separate review. Keep
  `app/play/projects/[study]/page.tsx` and legacy bookmarks
  aligned with `lib/play-side-projects.ts`. Update the v1 schema and
  `docs/architecture/portfolio-context.md` together. Run
  `tests/portfolio-context.test.mjs` and the built publication Worker tests.
- `lib/server/publication-request-context.ts`: request-scoped promise sharing
  for availability, metadata, and rendering, isolated by actual bindings and
  fail-closed mode. `public-content-selector.ts` owns indexed publication merges.
- `lib/work-query-policy.ts` and `worker/public-request-policy.ts`: bounded
  Work queries and unsupported-action rejection before framework execution.
  Keep valid legacy filters and RSC navigation; no blanket public POST allowance.
- `lib/server/connectors/**`: provider contracts, clients, credentials, OAuth, refresh locks, public projectors, snapshots, audit, and retention. `refresh-guard.ts` decides when a refresh waits for the owner, `repository-refresh.ts` saves or holds it, and `repository-undo.ts` returns to the retained copy.
- `lib/server/strava-config.ts`: stable official-embed facade, separate from the generic connector repository. `lib/server/strava/` owns parsing, actual-origin framing policy, manual verification, persistence, and public projection. Header diagnostics are owner-only and never claim visual success.
- `lib/server/travel/**`: Postcard Planet drafts, policy, public projection, versioned publication, retention, uploads, and media authorization. Public atlas and paginated trip projectors stay narrower than stored publication records.
- `app/studio/travel/**` and `app/api/studio/travel/**`: owner-only Travel Desk and writes. Exact GPS and original filenames remain browser-local intake suggestions and never enter public state.
- `lib/server/simulation/**`: bounded session, budget, approval, grounding, and model-gateway contracts.
- `worker/**`: host/tier enforcement, Cloudflare Access, CSP, headers, throttling, request correlation, and retention/cleanup maintenance. Cron must never synchronize provider collections.
- `lib/release-refresh.ts`: replaces a page that names files from an earlier
  release, once. `components/StylesheetCheck.tsx` and `worker/retired-scripts.ts`
  deliver it. Keep public HTML at `private, no-cache`: Safari applies
  `stale-while-revalidate` to whole pages.
- `build/earlier-stylesheets.ts`: one-time bridge for pages saved from v2.10.1.
  Delete it and its folder in the first release after 05:10 UTC on
  30 December 2026.
- `build/vinext-worker-manifests.ts`: build-time rebasing of known Vinext
  manifest paths before chunk hashing; never patch installed dependencies or
  completed release artifacts to repair a build.
- `drizzle/**`: ordered immutable D1 migrations.
- `tests/**`: content, copy, backend/security, rendered, environment, and browser acceptance.
- `scripts/lib/release-coverage.mjs` extends CI classification with the complete
  deployed-to-candidate range and feature modes. `validation-receipt.mjs` binds
  reusable bundle/rendered checks to exact bytes, configuration and suite inputs;
  `release-resume.mjs` collects exact-SHA evidence without promoting traffic.
- `docs/README.md`: documentation authority map. Every canonical documentation
  authority is listed there exactly once; support policy files are still
  scanned by `docs:check` without becoming competing authorities.
- `docs/operations/bootstrap.md`, `staging.md`, `previews.md`, and `release.md`:
  distinct hosted-operation authorities for one-time provisioning, live
  candidate validation, synthetic review environments, and production
  promotion respectively. Do not merge their procedures back together.

## Content and Copy Ownership

- `content/curation/**` and `content/presentation/**`: reviewed canonical grouping and protected presentation inputs.
- `content/curation/portfolio-updates.v1.json` and `scripts/content/updates.mjs`:
  additive, owner-reviewed projects and metric observations. Preserve stable
  IDs and immutable legacy inputs; private corroboration never enters this file.
- `content/presentation/home-overview.v2.json`: exact Home metric IDs,
  short signal explanations, code-native icon IDs, and four bucket/illustration mappings.
  Runtime counts derive from visible WorkGroups; hidden work never contributes.
  The manifest is attested and participates in `COPY_VERSION`, but remains
  outside the freelancer copy surface.
- Career and Work-organization presentation manifests may map only to validated public IDs; they never add canonical facts or infer affiliation from organization names.
- `content/presentation/speaker-profile.v1.json` binds the About teaching section
  to one validated Talks/Programs bucket and four validated topic filters. It
  does not own visible prose or create a new speaking claim.
- `content/public/**`: generated, sanitized deployable artifacts; never hand-edit.
- `content/copy/pages/**`: Git-owned page presentation prose.
- `content/copy/work-groups/**`: Git-owned WorkGroup display/short titles,
  summaries, role summaries, and optional fact-checked detail notes, each bound
  to a stable sanitized ID.
- `scripts/lib/copy-deck.mjs`: strict plain-text parser and generator.
- `lib/copy.ts`, `lib/copy-contract.ts`, `lib/copy-ownership.ts`, `lib/copy-voice-contract.ts`: typed registry, runtime ownership, owner-only page/risk reporting, and deterministic public-voice policy.
- `scripts/copy-voice-check.mjs` and `scripts/lib/copy-voice.mjs`: copy voice and claim-qualification audit tooling.
- Generated copy modules are ignored build products. Copywriters commit only the source Markdown deck.

Runtime precedence is: sanitized canonical facts and structure, then published D1 visibility/order/caveats/metric wording, then declared Git-owned copy fields. D1 values shadowed by the deck are reported for owner review rather than silently becoming authoritative.

## Public UI and Language Contract

- `frontend-design` is the only creative skill and is required when public-language work changes layout, interaction, or hierarchy.
- Work stays a two-dimensional, server-rendered semantic color calendar; copy changes do not authorize a second archive or WebGL navigation.
- Home uses one equal-weight three-node signal circuit and one four-area SVG/HTML
  overview. Work-type labels and illustration IDs lead directly to bucket-filtered
  Work; topics and counts remain in the archive. No representative projects or
  new category routes. Work offers Search and Topic first, Work type and Format
  on demand, and year filtering through calendar headings.
- Filtered Work uses a flat list for one work type and simple non-collapsible
  headings across types. `/work/[slug]` pages are compact canonical evidence
  leaves whose work-type and topic links return to the filtered Work view.
- Public narrative uses a personal technical voice when authorship or choice
  matters and the sequence outcome → mechanism → proof → meaning. The copyable
  About speaker bio deliberately uses third person. Keep one claim per sentence
  and its qualifier adjacent.
- The copy deck owns only allowlisted presentation prose. Sanitized canonical facts and D1 publication state remain authoritative for identity, metrics, evidence, visibility, ordering, and caveats.
- Keep motion brief, interruptible, and nonessential. Do not use copy or presentation work to introduce film, autoplay, or scroll capture.

## My Room Contract

- `/play` performs zero connector or Travel reads and offers a semantic eight-object directory.
- `/play/watch`, `/play/read`, `/play/listen`, `/play/collect`, `/play/play`, and
  `/play/move` load only their associated provider; `/play/travel` loads only
  the sanitized Travel publication.
- Canvas is decorative and `aria-hidden`; semantic controls, direct routes, browser Back, Escape, and focus restoration are authoritative.
- Do not import Three/R3F into Worker, Studio, Home, Work, Sources, initial Play, connector modules, or Simulation.
- Preserve poster/static fallback for narrow screens, coarse pointers, reduced motion, forced colors, Save-Data, zoom, WebGL failure, and context loss.

## High-Risk Seams

- `scripts/build-content.mjs` orchestrates `scripts/content/**`; refresh the public attestation whenever generator, curation, or output changes.
- Connector repository facades span credentials/OAuth, public projectors, snapshots, locks, audit, retention, Studio, Play, and privacy tests. Change the whole contract, not one facade.
- Every connector collection refresh is an explicit owner Studio action. Public reads, callbacks, credential saves, and cron never call provider data APIs; a failed or held refresh preserves the active last-known-good snapshot.
- Preserve the provider-local **Connect → Allow public use → Sync → Show**
  lifecycle. Scope literals and enforcement modes remain server policy; routine
  Studio UI shows one permission record and one next action. Spotify/Discogs
  acknowledgements remain separate, and Strava save/Verify stays outside the
  generic snapshot repository.
- Discogs uses OAuth 1.0a, bounded sequential pagination, no provider artwork, and the unified owner-only publication approval gate. Accepted snapshots do not age out.
- Travel is not a connector. It uses isolated D1/KV/R2 state, whole-trip atomic publication, publication-aware media delivery, and the `TRAVEL_ATLAS_MODE` gate. Preview uses synthetic fixtures and never receives R2.
- Simulation keeps model prose separate from trusted fact cards, never stores free text or model prompts/responses, and must retain an authored fallback when AI is unavailable.
- A disabled Simulation is unreachable by design: no Play control, sitemap
  entry, public route/API response, or Play-loaded client bundle. Keep dormant
  implementation and owner data intact for a separately reviewed activation.
- Hosted tier configuration is exact and mutually exclusive. Fixture mode is preview-only; staging and production must fail closed on missing or inconsistent bindings.
- Worker middleware—not a successful local page—owns production security behavior.
- Four exact-SHA GitHub workflow runs are the normal release evidence. If
  hosted minutes or artifact storage are unavailable, the explicit owner-local
  path may run Validate, Gitleaks, and Browser Quality on the owner machine
  from exact `origin/main` against one final prepared artifact. It writes only
  an ignored mode-`0600` owner attestation; the pinned CodeQL action still runs
  on the verified one-time AMD64 owner runner. Release guards re-query CodeQL
  and bind the receipt digest, exact pushed ref, and final artifact through
  attestation.

## Editing Discipline

- Keep route files thin, runtime validation centralized, and public projectors exact.
- Use `lib/server/runtime-env.ts` instead of direct runtime `process.env` access.
- Preserve semantic HTML, visible focus, no-JavaScript content, reduced-motion final states, forced-colors support, and long-copy wrapping.
- Preserve redirects unless measured compatibility removal is explicitly in scope.
- Split large files only as a deliberate tested refactor, not incidental cleanup.
