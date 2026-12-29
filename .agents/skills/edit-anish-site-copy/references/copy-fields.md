# Copy Fields

## Editable Sources

- `content/copy/pages/site.md`: navigation, footer, global labels, and shared metadata wording.
- `content/copy/pages/home.md`: homepage framing, signal/overview headings, calls to action, and homepage metadata. The signal values, short signal explanations, icons, and bucket/illustration mapping are protected elsewhere.
- `content/copy/pages/about.md`: introduction, teaching summary and topics, copyable speaker-profile prose, calls to action, and About metadata. The separate career manifest owns chronology periods, organizations, and trajectory labels.
- `content/copy/pages/work.md`: Work archive introduction, search wording, and metadata.
- `content/copy/pages/play.md`: room overview, object descriptions, Room controls, guitar rig framing, Travel doorway/atlas framing, and Play metadata.
- `content/copy/pages/simulation.md`: dormant Simulation introduction, CTA, nonfactual encounter flavor, instructions, and metadata. Editing it does not enable the route.
- `content/copy/pages/sources.md`: Sources framing and approved methodology prose.
- `content/copy/work-groups/<slug>.md`: one stable WorkGroup's display title, short title, summary, and role summary; optional fact-checked `detail-note` provides contribution or experiment limits inside Sources.
- Optional fact-checked Work notes: `work-done-1..3`, `impact-1..2`, and
  `skill-1..5`. Use consecutive fields; no empty or duplicate entries. Each needs
  project-specific evidence, not an inferred skill or invented impact.

Only edit the text between fixed headings. A field may be one line or multiple paragraphs according to the registry; validation reports the exact rule when a draft is too long or paragraph-incompatible.

About's speaker fields divide cleanly by review class:

- Fact-check: `speaker-bio`,
  `speaker-topic-agent-systems`,
  `speaker-topic-agent-systems-description`,
  `speaker-topic-evaluation-observability`,
  `speaker-topic-evaluation-observability-description`,
  `speaker-topic-foundation-models`,
  `speaker-topic-foundation-models-description`,
  `speaker-topic-ml-systems-infrastructure`, and
  `speaker-topic-ml-systems-infrastructure-description`.
- Editorial: `speaker-heading`, `speaker-eyebrow`, `speaker-topics-heading`,
  `speaker-copy-cta`, `speaker-work-cta`, and `speaker-linkedin-cta`.

The topic destination IDs and LinkedIn URL are not copy fields.

## Editorial Fields

These usually accept direct copy review:

- Page framing and section introductions.
- CTA wording.
- Room/object flavor text.
- Search placeholders and non-behavioral visible labels.
- 404, navigation, footer, SEO title, and social description wording.

Do not change a destination, action, route, or accessible behavior merely because its visible label is editable.

## Fact-Check Fields

Owner verification is required for:

- Profile headline and summary.
- WorkGroup display title, short title, summary, and role summary.
- Career trajectory and methodology/counting prose.
- About biography, speaker bio, and demonstrated speaker-topic wording. The speaker bio deliberately uses third person so an organizer can reuse it directly; short paragraphs are allowed when they improve scanning.
- Any statement naming dates, organizations, scope, attribution, product behavior, or technical capability.

`npm run copy:diff -- --base <ref>` groups changed keys by risk and affected route. Treat `fact_check` as a review requirement, not a suggestion.

## Fixed Syntax

Keep these exact:

```text
<!-- copy-page: home -->
## hero-headline
<!-- copy-record: group:products:wandb-mcp -->
```

The marker binds a human-readable file to a stable sanitized record. Changing it is a structural/data change and the parser rejects it.

Literal Play object names and destinations are structural. Use the current
`components/play/room-platform/room-object-contract.ts` and its room registry
for the object and label mapping. Edit the adjacent descriptions and screen
framing in the Play deck; route or literal-label changes use maintenance.

Home's protected `content/presentation/home-overview.v2.json` is not an
editable copy source. Request changes to its metric IDs, short signal explanations, icon
IDs, bucket/illustration IDs, or ordering through engineering and owner review.

Gear facts and instrument configurations live in `content/play/gear.v1.json`; public
notes use `rig-note-<stable-id>` in the Play deck. Keep the FGN's Fluence Moderns
inside its guitar note. The Duo-Sonic year and Desert Sand finish are unconfirmed.
Catalog matches, a wishlist and confirmed ownership are separate facts. Pair with
maintenance for corrections, new fields, and Equipboard reconciliation.
