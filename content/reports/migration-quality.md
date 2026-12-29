# Canonical content migration quality report

Generated from four immutable source files plus reviewed canonical and presentation curation. Content version: `ec8120e0e8df366c`.

## Source accounting

| Source | Plan baseline | Current parsed | Accounted |
|---|---:|---:|---:|
| Public footprint CSV | 184 | 184 | 176 published, 8 withdrawn |
| Impact metrics CSV | 61 | 85 | 85 |
| Reviewed metric additions | — | 10 | 10 |
| Public footprint Markdown | — | 13 level-two sections | 13 owner narrative blocks |
| Impact report Markdown | — | 10 level-two sections | 10 owner narrative blocks |

The impact CSV has **24 more rows** than the plan baseline. The importer preserves those immutable observations; separately reviewed aggregate additions do not rewrite the CSV.

The canonical bundle also contains **74 reviewed supplemental records** from the supplied Markdown and versioned portfolio updates. Owner-reviewed descriptions may have no public materials; they never expose private links or masquerade as public code. Original footprint observations are unchanged; withdrawn rows stay in the CSV and are listed with a reason in the canonical curation.

## Footprint inventory

| Category | Rows |
|---|---:|
| event | 49 |
| external_reference | 24 |
| recording | 23 |
| open_source_pr | 21 |
| article | 15 |
| mirror | 12 |
| translation | 11 |
| technical_report | 9 |
| open_source_repo | 7 |
| profile | 6 |
| producer_credit | 4 |
| course | 3 |

- Confidence distribution: high 171, medium-high 8, medium 3, low 2.
- Repeated normalized titles: 23; repeated canonical URLs: 44.
- Recording duration represented: 69194 seconds (19h 13m 14s).
- Known MLOps Community URL corrections applied: 1.

## Relations

| Predicate | Generated |
|---|---:|
| derivative_of | 1 |
| implements | 7 |
| mirror_of | 12 |
| part_of | 7 |
| recording_of | 22 |
| references | 6 |
| translation_of | 12 |

Recording relations require a unique best typed match across URL role, date, exact title, and organization. Reviewed curation supplies explicit corrections and relationships; title-only ties never write a relation.

## Canonical entities

- Entity groups: 186 (artifact 35, occurrence 86, program 8, work 57).
- Source observations keep stable opaque IDs and retain their legacy IDs and route aliases.
- Work, occurrence, artifact, and program groupings preserve every source item; representations and context records remain inspectable without inflating unique-work views.

## Public WorkGroups

- Public WorkGroups: 108 (courses-learning 11, products-open-source 13, talks-programs 57, writing-research 27).
- Every public `unique_work` entity belongs to exactly one WorkGroup, including the reviewed EvalForge supplemental work.
- Explicit curation groups related courses, workshop editions, regional broadcasts, repeated talk deliveries, pull-request families, and production credits without changing canonical entity IDs or legacy routes.
- Remaining eligible entities receive deterministic standalone groups; context entities never become standalone WorkGroups.
- Owner-only grouping ledger decisions: program_sibling 2, reference_only 30, same_occurrence_representation 32, same_story 20, standalone 88.
- Duplicate titles and URLs alone never create a grouping; the ledger requires explicit curation, typed relations, or deterministic standalone classification.

## Publication projection

- Owner bundle: 250 items (176 footprint observations + 74 reviewed supplemental records), 95 exact metric observations plus 19 reviewed public projections, 257 evidence records, and 23 source narrative blocks.
- Public bundle: 250 public items, 186 canonical entities, 108 WorkGroups, 19 rounded or derived public measures in 4 presentation groups, 237 public evidence records, and 9 collections.
- Legacy exact metric observations remain only in the ignored owner bundle. The versioned update input contains only owner-approved, public-safe aggregates.
- Dated active-claim replacements select the Home MCP checkpoint and cross-year program total without deleting older owner observations. October review dates are not invented measurement cutoffs.
- Public metrics contain display strings and qualifiers, never raw numeric value fields.
- Internal evidence URLs, source excerpts, local paths, and source hashes are excluded from public output.

Public measure records:

- `metric:courses:enrollments:2026-11-14`
- `metric:courses:same-day-account-share:2026-07-30`
- `metric:course:llm-apps-evaluation:launch-signups:2025-01-10`
- `metric:project:wandb-mcp-server:tool-calls:2026-11-14`
- `metric:project:wandb-mcp-server:audience:2026-06-11`
- `metric:project:wandb-mcp-server:returning-share:2026-06-11`
- `metric:project:wandb-mcp-server:weekly-reengaged:2026-07-28`
- `metric:events:pipeline-supported:2026-11-14`
- `metric:events:ic-associated-pipeline:2024`
- `metric:event:nvidia-gtc:leads:2024`
- `metric:event:fully-connected-sf:reach:2024`
- `metric:archive:event-references:2026-07`
- `metric:archive:recording-hours:2026-07`
- `metric:project:wandb-mcp-server:weekly-active-growth:2026-10-22`
- `metric:project:wandb-mcp-server:returning-share:2026-10-22`
- `metric:project:wandb-mcp-server:lifetime-identities:2026-10-22`
- `metric:project:wandb-mcp-server:peak-companies:2026-10-22`
- `metric:project:wandb-mcp-server:users-owner-report:2026-11-15`
- `metric:project:wandb-mcp-server:wreus-owner-report:2026-11-15`

## Private or excluded metric families

The following source metric families remain exact only in the owner bundle unless represented by a separately reviewed rounded public claim:

- `all_time_tool_calls`
- `analyst_interactions`
- `attendees`
- `attributed_qo_pipeline_arr`
- `average_weekly_active_identity_growth_pct`
- `avg_calls_per_user`
- `campaign_leads_all_courses`
- `completions_tracked`
- `course_enrollments_milestone`
- `course_sourced_wandb_signups`
- `enrollees_now_on_paid_org`
- `enrollments_existing_wandb_users`
- `enrollments_total`
- `enterprise_adopters`
- `events_as_core_ic`
- `first_run_on_or_after_enrollment`
- `first_runs_on_or_after_enrollment`
- `first_weave_call_on_or_after_enrollment`
- `first_weave_calls_on_or_after_enrollment`
- `free_user_email_first_line_coverage`
- `internal_alpha_shipped`
- `invited_sessions`
- `join_date`
- `launch_signups_first_36_hours`
- `leads`
- `lifetime_recorded_identities`
- `named_accounts_supported`
- `official_nvidia_blueprint`
- `open_source_release`
- `owner_reported_users`
- `owner_reported_wreus`
- `peak_observed_companies`
- `pipeline_supported_usd`
- `pod_ownership`
- `previously_observed_active_identity_pct`
- `production_tool_call_events_30d`
- `registered_tools`
- `registrants`
- `returning_user_share_of_wau`
- `sellout_status`
- `session_delivered`
- `shipped_in_wandb_sdk`
- `team_commitment`
- `top_tool_calls_gql`
- `total_users_at_launch`
- `unique_orgs`
- `unique_orgs_current`
- `unique_users`
- `unique_users_current`
- `weekly_active_users`
- `weekly_active_users_last_complete_week`
- `weekly_reengaged_users`

Completion floors, paid-organization associations, aggregate course-campaign leads, failure or support telemetry, private projects, customer names, team allocations, and warehouse-only attribution views are not copied into public data.

## Verification checks

- Stable opaque source-observation IDs are unique across all 250 items; legacy IDs and old route slugs remain aliases.
- Every organization, entity, evidence, relation, collection, and metric subject reference resolves.
- Every WorkGroup member, context entity, item, organization, and metric presentation reference resolves.
- All 176 published footprint rows and 95 impact rows retain source-row fingerprints in the owner bundle.
- Tool-call display values are validated against currency prefixes.
- Item-detail metrics require an explicit item or canonical-entity subject; collection metrics are never inherited implicitly.
- The public projection contains only `public` publication states and `public_web` evidence.
- Public URLs pass protocol and blocked-domain checks.
- Re-running the importer with unchanged inputs produces byte-identical generated outputs.
