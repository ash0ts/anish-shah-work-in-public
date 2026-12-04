# Operational observability

The release configuration records one explicitly redacted custom event for
every dynamic Worker response and runs an hourly retention cron. Cloudflare
invocation logs are disabled because they include request URLs. True static
asset hits served before the Worker may be untraced; every request that reaches
the Worker, including asset misses and image optimization, is traced. Dynamic
events contain only a random request ID, release SHA prefix, method, coarse
route class, response status, and coarse duration bucket.
These custom events never contain hosts, paths, URLs, query strings, identities, tokens, OAuth
codes, state, headers, exceptions, or provider payloads.

This is not a guarantee about Cloudflare platform logs. Exception records can
still include request URLs when invocation logging is disabled. Treat platform
logs and exports as sensitive, restrict access, and do not paste them into PRs.
The Worker rejects unsupported Server Actions before framework decoding to
avoid unnecessary exception records; useful error monitoring remains enabled.
Unknown HTTP methods are reduced to `OTHER` in custom events.

Every dynamic response returns the same correlation value in `x-request-id`.
Use that value to locate its bounded event; do not add request data to make an
incident easier to search.

The owner-only `GET /api/studio/health` endpoint reports only release SHA,
content version, copy version, canonical-origin readiness, migration state,
retention heartbeat, sanitized connector status, and bounded simulation health.
Simulation health contains campaign/AI/provider/model settings, configured
state, coarse fallback rate, daily count/cap, last successful generation time,
approved provider names, and a one-way approval-state digest. It contains no
approval references, prompts, responses, visitor identifiers, free text, model
payloads, or provider collection data. The endpoint is protected by Access and
the exact owner allowlist and is always `private, no-store`.

## After every release

- Confirm anonymous 2xx responses for public pages, robots, sitemap, and public
  connector envelopes.
- Confirm Studio requires Access and a non-owner is denied.
- Confirm `/api/studio/health` matches the deployed SHA, `CONTENT_VERSION`, and
  `COPY_VERSION`, and has
  a current retention heartbeat.
- In `coming-soon` mode, confirm owner health reports the mode as unconfigured
  and that model-call/session counters do not change from public visits. Stored
  owner approvals may remain in D1, but the release plan carries none and the
  placeholder cannot use them. When the campaign is enabled, confirm Gateway readiness, the planned provider
  names/digest, and the configured daily model ceiling. Investigate fallback
  rate changes without adding prompt or response logging.
- Inspect Studio connector health. Refresh a configured provider only when the
  owner deliberately intends to synchronize it; neither observation nor public
  traffic performs that action.
- Confirm the release commit, Worker version, content version, copy version, D1 bookmark, and
  smoke-test time are recorded under `releases/`.

## Logs and cron

Use Cloudflare's current dashboard or Wrangler tail without adding request
bodies, full URLs, OAuth query strings, Access assertions, identities, or
connector payloads to custom events:

```bash
npx --no-install wrangler tail anish-shah-work-in-public
```

The scheduled retention handler should run hourly at minute `17`. Investigate a
heartbeat older than three hours before the 24-hour OAuth-transaction retention
maximum is threatened.
`worker_maintenance_complete` is emitted only after connector, Simulation, and
Travel maintenance all succeed. It contains only the event name and release
prefix; a failure emits `worker_scheduled_failure` instead. An absence monitor
must check a three-hour window, not merely alert on explicit failures.
Connector synchronization history and Studio status are the primary provider
health signals. The hourly cron performs retention and cleanup only; it never
calls a provider collection API. Strava remote health checks occur only on
Studio save or **Verify now**.
Simulation budget counters and the coarse fallback bucket are the primary model
health signals. Cloudflare AI Gateway prompt/response logging and response
caching remain disabled; do not enable them during debugging. Use request IDs,
safe status codes, authored-fallback counters, DLP/Guardrail events, and
Gateway aggregate cost/latency instead.

## Escalation conditions

- repeated 5xx responses or public rendering failures
- Studio unexpectedly public or owner unexpectedly denied
- connector display without an active required publication approval, or
  Discogs saved-snapshot display without `retain_last_known_good`
- retention heartbeat older than three hours
- sudden artwork proxy rejection/rate-limit spikes
- D1 migration mismatch or failed publication reconciliation
- simulation Gateway unexpectedly unconfigured while `campaign-v1` is active,
  approval digest drift, daily cap exhaustion, or sustained elevated/high
  authored fallback

Follow [incidents](./incidents.md) for containment. Configure notifications for
CPU-limit failures, five or more server failures in ten minutes, and no successful
maintenance event for three hours. Deduplicate repeat notifications hourly.
Record actual account-side configuration in the release review; documentation
alone does not establish that a monitor is active.

## Spending and field performance

Workers Paid is the intended tier. Additional-usage notifications at $1 and $5
are Workers-only alerts, not total-account caps; they must not automatically
disable service. Monitor D1, R2, Images, and other product charges separately.
The generated production Worker has a 5,000 ms CPU ceiling and filtered Work
requests have a separate 120/minute salted-client limit. Do not increase these
limits to conceal repeated failures.

The request limiter is approximate and per Cloudflare location, not a global
hard billing cap. A deployment's **100% traffic** badge is a traffic allocation,
not resource saturation. Compare CPU-limit outcomes, actual usage, and the
relevant billing window rather than inferring a leak from that badge.

### Use the paid tier deliberately

Keep first-party hashed assets on the native assets binding; do not route every
asset through Worker code. Keep D1 authoritative and use its Time Travel bookmark
before a release. Do not add cross-request HTML/publication caching to spend an
included allowance: immediate visibility and revocation remain requirements.

Workers Builds currently includes 6,000 minutes/month on Paid (last verified
2026-11-16). Pilot it only as an isolated, non-promoting validation job, with an
explicitly reviewed repository connection and no production credentials. Measure
installation, build, browser compatibility, artifact export, and total duration
before changing CI. A custom build service is not a replacement for exact-SHA
security evidence or the guarded owner checkpoint. Keep the existing runner
fallback until equivalent evidence and artifact reuse are demonstrated.

Keep redacted logs at the shortest useful retention. Recheck Observability's
announced December 1, 2026 pricing transition before enabling additional ingestion
or retention; Workers, storage, Images, and other product allowances are separate.
No additional subscription is required merely to use Workers Paid well.

References (last verified 2026-11-16):
[Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/),
[Builds limits and pricing](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/),
[static asset billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/),
[D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/),
[Observability pricing](https://developers.cloudflare.com/observability/pricing/),
and [rate-limit semantics](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/).

Compare CPU failures, 5xx responses, filtered-page crawl volume, and spend after
24 hours and seven days. Review search coverage and real-user performance after
28 days. Field targets are p75 LCP ≤2.5 s, INP ≤200 ms, and CLS ≤0.1. Laboratory
scores are separate evidence; low traffic means insufficient field data.

## Visitor measurement

Keep Cloudflare Web Analytics automatic injection disabled without deleting its
historical reports. The old beacon could send a Studio URL as a referrer or in
a late event, even with `spa:false`. The Worker adds `no-transform` to HTML
without changing private cache rules. Keep the CSP same-origin.

The signed-out public footer and Privacy page offer an off-by-default checkbox.
Global Privacy Control overrides it. The only stored browser value is the
preference. Clean public document loads can report one entry source and Web
Vitals; eligible actions also include project and Room opens, artifact clicks,
speaker copies, and rig opens when the rig is present. Room load time and
fallback are separate events. A page load, click, and copy do not form a
visitor history. The collector receives no URL, raw referrer, cookie, visitor
identifier, provider data, or client timestamp. Exact approved source tags
are mapped in the browser; other query-bearing views are excluded.

The production Worker has a write-only Analytics Engine binding and a separate,
salted 60/minute per-location rate limit. A missing, malformed, or unavailable
owner setting discards events. Keep it paused for the first candidate check.
Run the synthetic browser test against the exact build, verify no old beacon
appears on public HTML, and inspect the live collector request envelopes with
the collector paused. Then use **Studio → Site measurement → Accept opted-in
measurements**. **Pause measurement** stops new storage without removing the
browser preference or deleting previous events.

Use the fixed aggregate queries from `scripts/site-measurement-report.mjs`
in the owner-only Cloudflare dashboard or with a locally held **Account
Analytics: Read** token scoped to this account. Start without `--read` to
inspect the queries. Never add a reporting token to the Worker, repo, or logs.
The script suppresses estimates and p75 values below 30 actual observations per
group. Weighted estimates account for Analytics Engine sampling. Retention is
three months. The report does not estimate unique people. Compare LCP, INP and
CLS with [field thresholds](https://web.dev/articles/vitals), not Lighthouse
scores. No INP from a load without interaction is missing data, not zero.

In the private Cloudflare scorecard keep these rows separate:

| Question | Source | Check |
| --- | --- | --- |
| Traffic and crawling | Zone aggregate requests and verified crawler categories | Public traffic and crawler requests, not people; do not export raw URLs |
| Reliability | Worker metrics and redacted maintenance logs | CPU-limit outcomes, Worker 5xx, and last maintenance success |
| Field speed | Fixed Analytics Engine query | Sample count and weighted p75 per page group |
| Actions and entries | Fixed Analytics Engine query | Event counts by group or coarse source; no session stitching |
| Cost | Account usage, separated by product | Workers, D1, R2, Images and Browser Run are separate meters |

Send runtime monitors only to the existing owner email. Count any CPU-limit
outcome, at least five production Worker 5xx responses over ten minutes, and
zero `worker_maintenance_complete` events over three hours. Use an hourly
repeat interval and preview each query before saving. Verify a missing
heartbeat alerts on zero matches, not only on an explicit failure.

For a post-release Browser Run pilot use one signed-out session and only
Home, the MCP project, and Play. Inspect HTTP status and semantic headings;
rendering the Room in real Chromium and WebKit is a separate gate. Close the
session in a finally block or use Stop in Script Studio, and track total
browser time against the one-hour pilot budget. Keep Workers Builds disconnected
if its token requires production write permissions; compare times only after
a no-deploy, trusted-branch build is possible without that grant.

Official references (last verified 2026-12-04):
[Workers spending controls](https://developers.cloudflare.com/workers/platform/spend-management/),
[Analytics Engine limits and retention](https://developers.cloudflare.com/analytics/analytics-engine/limits/),
[Analytics Engine SQL](https://developers.cloudflare.com/analytics/analytics-engine/sql-api/),
[Browser Run scripts](https://developers.cloudflare.com/changelog/post/2026-11-20-script-endpoint/),
and [Cloudflare Monitors](https://developers.cloudflare.com/notifications/monitors/).
