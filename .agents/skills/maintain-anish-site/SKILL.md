---
name: maintain-anish-site
description: Implement, diagnose, validate, or release changes in the Anish Shah site repository. Use for application code, content contracts, providers, infrastructure, CI, gear/Equipboard reconciliation, and repository documentation. Follow the current user request while preserving private-data boundaries and guarded release mechanics; use the copy skill for public wording.
---

# Maintain Anish Site

## Choose the requested outcome

- **Review:** inspect and recommend; don't edit or publish.
- **Implement:** make and verify the scoped change through its owning source.
- **Preview:** serve the tested build with isolated synthetic data and share
  the URL, version, and any failed or unchecked behavior.
- **Release:** follow `docs/operations/release.md` only when authorized. Preview
  approval, production promotion, and unrelated data/provider changes are distinct.

- Read `AGENTS.md` and `git status`; preserve unrelated work and manual edits.
- The latest explicit user instruction supersedes older plans and repository
  presentation defaults. Update source contracts and tests with the correction.
  Do not silently restore an earlier choice.
- Protected means change through the owning source with appropriate checks—not
  refuse an owner-authorized change. Do not hide requested figures because a
  definition is incomplete; preserve honest owner-reported provenance and leave
  unknown definitions unknown.
- Ask only when missing information materially blocks the outcome or new
  authority is needed. Explain a concrete security/privacy conflict and continue
  unaffected work.

## Read the relevant reference

- Code ownership, UI, Room/Pocket Room, Travel, Simulation, or assets:
  [repository map](references/repository-map.md). Use `frontend-design` for
  visual/interaction work; inspect the current site rather than imposing a
  generic aesthetic.
- Canonical facts, WorkGroups, metrics, presentation manifests, or publication:
  [content contract](references/content-contract.md).
- Public words: pair with `$edit-anish-site-copy`. Authorized layout, new fields,
  or metric placement uses the engineering lane, not a copy-only handoff.
- Connectors, Studio, OAuth, hosted environments, security, or production:
  [connector and release boundaries](references/connectors-security-release.md).
- Guitar inventory, missing Equipboard entries, or collection comparison:
  [gear collection workflow](references/gear-collection.md).
- Tests and delivery: [validation matrix](references/validation-matrix.md).
  Human-readable architecture is in `docs/architecture/codebase-tour.md`;
  production procedure is in `docs/operations/release.md`.

Read only references relevant to the task. Do not re-copy their inventories into
every plan or final answer.

## Implement and validate proportionally

1. Trace the owning source. Edit curation, the copy deck, presentation manifests,
   server policy, or application code—not generated JSON, D1/KV envelopes, or
   client output. Regenerate dependent content, copy, and attestations.
2. Implement the smallest coherent change. Preserve stable URLs, hidden-work
   filtering, factual boundaries, semantic HTML, and relevant accessibility.
   Add behavior-level coverage for repaired invariants.
3. While iterating, run the smallest check that can catch the failure. For PR
   handoff, classify the full diff (commits and local edits) against the actual
   PR base. For a PR targeting main:
   `node .agents/skills/maintain-anish-site/scripts/check-change.mjs --plan --base origin/main`.
   Run missing checks with `--run` or the listed commands. A fixture path or
   a repair-only diff is not PR or release evidence.
4. Use `docs/testing.md` for check scope and matching artifact receipts and
   `docs/operations/previews.md` for preview setup. Reuse one build for affected
   rendered and browser checks; don't substitute a rebuild for a failed test.
5. Report what was implemented, tested (include per-browser failures or
   unavailable capacity), served locally, pushed, and deployed as applicable.
   A green build is not a passing browser check or a production release.

## Boundaries that remain real

- Never publish secrets, raw provider payloads, private evidence, local paths,
  ignored state, or cross-environment credentials/snapshots.
- Public connector reads, OAuth callbacks, saves, and maintenance never refresh
  collections. Studio owns manual refresh. A failed or held refresh, a new
  sign-in, or a replaced credential preserves the accepted snapshot. Strava is
  separately configured and manually verified.
- Owner mutations require owner authorization, same-origin checks, bounded
  validated input, and sanitized no-store output. Preserve approval and
  publication gates without inventing new permissions.
- Keep rich runtimes and audio inside the scoped paths and intent/capability
  boundaries in `AGENTS.md`. No provider preload from Play. Disabled Simulation
  stays unreachable; unrelated copy work cannot activate it.
- Never rewrite applied migrations. Local, synthetic preview, staging, and
  production state stay isolated. No hosted mutation without the user's explicit
  authorization for that operation. Previews do not receive production data or
  provider credentials.

## Releases

The release runbook owns the exact commands, evidence and runner fallbacks.
Classify the entire last-deployed-to-candidate range, including feature mode
changes. Reuse receipts only for the matching source, artifact, configuration,
and suite. A runner outage is not a waiver.

`release:resume` prepares; it does not promote. Keep explicit publication
review, the signed-in owner checkpoint on the 0%-traffic candidate, guarded
promotion, and a recorded rollback. An executed failure remains blocking.

For skill edits, run structural validation and review the realistic
[intent scenarios](tests/intent-scenarios.md). These checks complement behavior
tests; neither frontmatter validation nor an agent's claim proves compliance.
