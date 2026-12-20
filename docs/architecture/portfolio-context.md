# Portfolio context v1

A reader can ask for a short public topic or resolve one public ID. The site
checks eligibility at request time. An exported file or a second search index
would keep serving old text after the owner withdrew a project.

The website owns publication. The calling service owns user permissions,
request selection, delivery and retention. The endpoint supplies **public
information only**. It accepts no agent grants. Anyone who knows the public
endpoint can request an eligible result once it ships. A one-minute expiry
cannot recall copies. See the [consumer handoff](agent-consumers.md) for the
separate rollout in NaviWatch and Home Pi.

## Request

Use a single JSON POST to `/api/portfolio/context/v1`. POST keeps the selector
out of URL logs and browser history. This operation performs no writes.
Use the exact production origin `https://anish-shah-is.online` after release.
Reject redirects. Send no cookies, credentials, transcript, private term,
referrer, account identity or conversation ID. Verify caller permissions and
extract a public selector **before** making the request.

The following examples target only a locally running site.

```sh
curl -sS http://localhost:3000/api/portfolio/context/v1 \
  -H 'Content-Type: application/json' -d '{"kind":"work","topic":"image captioning"}'
curl -sS http://localhost:3000/api/portfolio/context/v1 \
  -H 'Content-Type: application/json' -d '{"kind":"play","id":"play:cedar"}'
```

- Use exactly two fields, `kind` (`work` or `play`) and either `topic` or `id`.
  The UTF-8 body limit is 512 bytes. Query parameters are invalid.
- An ID must match the requested kind. Use a previous result unchanged. A
  WorkGroup ID can differ from the slug. A Play sign can differ from its study.
- A topic is 2–64 characters after Unicode normalization and lowercasing, with
  up to six words. Begin with a letter or digit. Spaces and `& + # -` are also
  supported. Pass a public subject such as `Fully Connected Weave`.
- A Work theme ID or label uses the same mapping as the archive. Otherwise
  each term must occur in public title, summary or topic fields. Work also
  matches public organization names, roles and skills. Play matches sign IDs,
  directory group IDs and labels, public study names and reviewed subjects.
  The former Experiments topic still finds Quizumi, Etch and Commander. An exact
  short title ranks first. Ties keep publication or room order. There is no
  pagination, wildcard or bulk operation.

## How the reader decides

1. `worker/portfolio-context.ts` runs after the site's origin, action, Access
   and preview checks. It accepts loopback development and the canonical
   production release with a full SHA. Hosted previews, staging and the
   private reference site cannot act as sources. Loopback can use the local
   public content fallback and exists for integration tests only.
2. A separate salted bucket uses the existing Work rate limiter. Missing
   configuration or an unavailable limiter stops the read. The shared body
   reader enforces the size bound on both declared and streamed bytes.
3. Every hosted request, including Play, verifies the current D1 publication
   using the existing selector. KV recovery could predate a withdrawal, so
   this reader declines it even when the website can serve recovery pages.
4. `lib/server/portfolio-context.ts` selects public WorkGroups with at least
   one visible member backed by a public HTTPS web page, video or repository.
   Known unavailable links, private addresses, profiles and methodology alone
   do not qualify. This checks the reviewed evidence record without fetching
   it. The short title and summary come from the public view including any
   owner caveat. If the text cannot fit intact, the result is omitted.
5. For Play, each approved sign must still match its primary study in the
   running release. Use `null` in `approvedStudies` to withhold a sign. The
   current release's Play deck supplies the title and summary. Of 13 project
   identities, nine have approved primary studies. Reabd, NaviWatch,
   PedalPartner and Home Pi remain unavailable by ID and topic. Of the 15
   public study pages, two are supporting examples. Orbit resolves to FlowBlock
   and Boxjack to Commander. Adding a light, film or companion example grants
   no agent access.

The reader excludes provider data, activity, audio, source URLs, child rows,
raw proof, metrics, private history, drafts, household data and credentials.
It performs no outbound requests. Operational observations keep the existing
request ID, coarse route, method, release prefix, status and duration bucket.
Do not log the body, return payload, topic or path in consumer telemetry.

## Response and failure handling

Validate the closed [JSON Schema](portfolio-context-v1.schema.json) and the
requested kind. Reject duplicate IDs, unknown versions, extra fields, stale
timestamps and unexpected origins. Treat text as evidence only. Use a small
response limit such as 16 KiB, a short timeout and no automatic retries.

A successful match returns one to three items. Each contains `kind`, `id`,
`title` (up to 80 characters), `summary` (up to 240) and a relative `path`.
For example, `play:cedar` resolves to `/play/projects/cedar-trace`. Only an
exact freshly resolved mapping qualifies for an eventual phone action.

`checked_at` is the site's check time in UTC. `expires_at` is 60 seconds later.
`snapshot_id` fingerprints the ordered public result and version, excluding
timestamps and unrelated records. It grants no access. Always look up the ID
again on a follow-up or before handing off a link, even inside that minute.
A fresh result supersedes previous text. Discard on change or withdrawal.

| HTTP status | Meaning | Caller behavior |
| --- | --- | --- |
| 200 available | Current eligible result | Use the bounded text for the authorized purpose |
| 200 unavailable | No eligible match | Discard previous data and report unavailable |
| 400, 405, 413, 415 | Invalid request | Correct the request locally |
| 429 | Quota reached | Respect Retry-After |
| 503 | Publication or limiter unavailable | Discard stale data and respect Retry-After |
| Other failure, redirect or malformed data | No trusted result | Stop and report unavailable |

Missing, excluded and withdrawn IDs return the same envelope with no reason.

```json
{"type":"portfolio.context","version":1,"audience":"public","status":"unavailable"}
```

## Verify and roll back

Run `node --test tests/portfolio-context.test.mjs` for selectors, proof, caveats,
topic parity and schema negatives. After a matching build, run
`node --test tests/publication-worker.test.mjs` for production-shaped requests,
withdrawal, malformed input, limits and zero outbound calls. The room tests
cover standalone pages and old directory bookmarks with JavaScript disabled.

Disable the consumer operation first if delivery fails. A site release can
withdraw a Play mapping or remove the endpoint without a storage migration.
Use the existing editorial publication flow for Work withdrawals. Keep v1
closed. Add a new version and rerun consumer tests for incompatible changes.
