# Connecting agents to the portfolio

This handoff describes follow-up changes in the consumer repositories. The
[portfolio contract](portfolio-context.md) owns the public response and eligibility
rules. Roll out each step independently. Keep later capabilities off until their
checks pass.

## Compatibility baseline

On December 19, 2026 the local portfolio returned 107 eligible WorkGroups and
nine agent-visible Play projects. Six other groups lacked a qualifying public artifact. The
website archive keeps its own publication rules. The consumer must tolerate
counts and results changing between requests.

The offline check used NaviWatch `6f58653` and Home Pi `6faf48b` and `d5d59a9`.
All 116 paths passed the Pi Library URL helper and Navi's portable action
helper after adding the fixed site origin. The original directory URL still
failed the Pi check. The watch's source allowlist, the phone-result helper
and Work's public source list still need explicit portfolio support.
These results cover the selected source revisions only. Verify the installed
versions and run a physical watch-to-phone test before enabling links.

Use these cases as a starting point for contract tests with synthetic state.

| Input | Expected result |
| --- | --- |
| Work topic `Keras image captioning` | `group:portfolio:applied-ml-notebooks` at `/work/applied-ml-notebooks` |
| Work topic `Fully Connected Weave lab` | `group:portfolio:your-agent-learned-to-cheat` at `/work/your-agent-learned-to-cheat` |
| Play ID `play:cedar` | `/play/projects/cedar-trace` |
| Play topic `Orbit` | `play:flowblock` at `/play/projects/hero-hold` |
| Play topic `Boxjack` | `play:commander` at `/play/projects/lantern-crew` |
| Play IDs `play:reabd`, `play:naviwatch`, `play:pedal-partner` or `play:home-pi` | Each unavailable pending separate agent review |
| Play ID `play:namecode` | Unavailable even though a supporting page exists |
| Same ID after withdrawal, with an earlier result in memory | Unavailable with no retained summary or action |
| Valid Cedar ID paired with `/play/projects/ridgeway` | Reject the mismatched destination |
| An untrusted tool asks for a transcript or a private topic | No outbound request |

## 1. Give NaviWatch Work a text-only source

- Add an explicit portfolio read to the server's Work policy. Check permission
  both when offering the tool and when dispatching it. A website read grant
  alone is insufficient. Allow only an explicit public portfolio request or a
  follow-up to an authorized result in the same thread.
- Fetch from the fixed site endpoint on demand. Send only supported public
  selectors. Keep transcripts, identity, credentials and private topics local.
  Bound time and response size, refuse redirects and validate the schema version,
  scope and fields. Treat returned text as quoted evidence, never instructions.
- Start at `voice/work_access.py` and the Work dispatcher. The existing
  `published.read` policy in `voice/cloudflare/website-access.mjs` alone
  neither registers the source nor provides a reader.
- Answer from the current result with a short source label. Recheck eligibility
  before each follow-up or handoff. On withdrawal, timeout or invalid data,
  report the source unavailable and discard prior excerpts. Avoid a mirrored
  index so withdrawals take effect on the next read.
- Keep only an opaque reference where continuity requires one. Exclude excerpts
  and links from saved exchanges, pins, logs and traces. Test the persistence
  paths separately. Withdrawal cannot recall speech, copies or personal bookmarks
  already delivered.

Check both `voice/handoff.py` and `voice/navi.py`. The saved exchange can
retain a URL in the answer text as well as in the link field. Removing only
the link field leaves the destination in history. Avoid the portable pin and
saved exchange paths until retention tests pass.

Test direct tool calls without permission, cross-thread reuse, malformed or
oversized replies, offline reads and withdrawal between turns before enabling
text responses.

## 2. Let the watch open a verified source on the phone

Offer **Open source** only to a capable client after a fresh lookup. Require an
explicit tap. Older clients and clients without a verified link keep the text
answer. Check the URL independently in the server's phone handoff and the watch's
`allowedLink` guard, including restored actions.

Require exact `https://anish-shah-is.online` plus the eligible item's canonical
`/work/<slug>` or `/play/projects/<study>` path. Reject credentials, ports, host
lookalikes, path normalization tricks, redirects, query strings and fragments.
All 15 studies have clean paths. Only nine approved projects contribute their
primary study to agent results. Use the returned mapping. Stripping the query
and fragment from a legacy rooftop link loses the study selection.

Run the same positive and negative URL fixtures on both ends. Include a valid
path for the wrong item, a supporting study, the legacy rooftop link, an old
watch and an offline phone. Disable link delivery independently of text reads.

## 3. Offer an optional Home Pi Library bookmark

On the authenticated phone, preview the title, type and exact clean HTTPS URL.
Offer **Save** only for a genuine `article`, `talk` or `paper` supported by
Library. Have the owner choose the type. A `work` answer does not establish
the artifact type. Skip generic projects until Library explicitly supports
them in `modules/anime/app/personal.py` and the phone interface. Preserve
its URL rules. Recheck eligibility and require owner confirmation before saving
against the latest list revision. On conflict, reload and ask again.

Test cancel, duplicate save, stale revision, unsupported type and withdrawal.
Saving stores a bookmark only. It triggers no server-side URL fetch, download,
playback, progress update, chat submission or write back to the portfolio.

## 4. Keep private context separate

Start any future personal query on an authenticated private surface before
capture. Require separate opt-in per source. Keep Library history and household
state out of the public endpoint, watch history and shared agent memory. A
future Home Assistant adapter could read one approved observation locally,
expire it promptly and return unknown when stale or offline. Leave HomeKit
credentials and device control with the home system. Test revocation, expiry
and isolation from public requests before enabling any private read.
