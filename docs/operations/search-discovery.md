# Search discovery

Home, About, Sources and the Work archive all link to public evidence. Search
engines do not need a second version of the site. Every visible project links
from one of four Work-type views and their ordinary page links. Only those
views and their in-range pagination get self-canonicals. Search, topic,
organization, year, and other combinations retain their index and crawl limits.
The sitemap lists the four Work entry points, not every page of results.

## Check the release

1. Read the deployed SHA from the signed-in owner checkpoint. Fetch the
   canonical sitemap and follow the four Work entry points without JavaScript.
   Compare visible project URLs. Check that hidden work is absent from links.
2. Use Search Console's live inspection for Home, About, MCP, ARIA, Fugue,
   Agent Lens and the Fully Connected lab. Record live fetch, canonical and
   actual index status separately. Check Bing's URL Inspection and sitemap
   readback. Confirm crawler access with platform-verified bot activity or
   webmaster live checks; a spoofed user agent is not proof. Keep search-bot
   access separate from scraping or training permissions.
3. Save an owner-local JSON review file with `releaseSha` and `changedPaths`.
   Run `node scripts/indexnow-review.mjs <owner-review.json>` first. It checks
   current sitemap membership and indexable self-canonicals without submitting.
   After review, set `OWNER_VERIFIED_LIVE_RELEASE_SHA` and the published
   `INDEXNOW_PUBLIC_KEY` and repeat with `--submit`. Use an exact 8–128 character
   IndexNow [proof file](../../public/89262a3a085f0a9e3c14ea6704c22101a745.txt)
   shipped with the checked build. The key is public proof,
   not an account token. An accepted notification is not indexing.

## Measure after release

The December 4 baseline used the owner's Google and Bing properties. Google
reported 71 impressions, one click, 18 indexed of 121 known URLs and three AI
answer impressions. Bing's sitemap was accepted with no reported impressions
or AI citations through December 2. No usable field performance sample was
available. Keep these date ranges with their counts.

At baseline, day 28 and day 56, capture:

- Indexed canonicals and discovered/not-indexed counts from each webmaster tool.
- Branded and nonbranded impressions and clicks. Keep any anonymized or missing
  query data as unknown.
- AI answer impressions or citations where each tool actually reports them.
- Opted-in coarse AI referrals from Analytics Engine. Referrer suppression
  makes these a lower-observed count, not a citation or attribution measure.

Use the same public questions, answer engines and scoring on every pass. Use a
clean signed-out or reset session with web access. Score each requested fact
as supported, incorrect or absent. Give separate scores for identifying the
right Anish Shah, describing only documented contributions, and linking to
supporting primary sources. Capture the date, engine, question and source
links. Keep missing data separate from mistakes.

1. Who is Anish Shah of Weights & Biases, and what kind of engineering does he do?
2. What did Anish contribute to the W&B MCP Server?
3. What parts of ARIA conversation behavior did Anish implement?
4. What decision or comparison does Fugue help capture?
5. What did Anish's Agent Lens studies examine, and what do they not establish?
6. Where can I find the Fully Connected lab on agents learning to cheat?
7. What courses or labs has Anish made about agent evaluation?
8. Where is Anish Shah's speaker profile, and which topics does it list?

For approved backlink updates, use the existing canonical profile links.
Draft, do not post: GitHub profile → Home; LinkedIn featured link → About or
the relevant project; author profiles → About and the documented article;
conference listing → speaker section or its exact lab. Keep the existing
affiliation and identify the contribution rather than assigning ownership of
an entire product.

## Private retrieval experiment

Compare the existing Work matcher with a dedicated upload-only Cloudflare AI
Search instance. Review the input manifest against the live sitemap; upload
only already-public titles, summaries, canonical links and public sources.
Never attach the production D1, R2, website crawler, or visitor traffic.
Turn off public endpoints and generation. Keep each document bounded and
exclude any project whose materials are not public.

Freeze ten exact titles, ten paraphrases and the expected project IDs. Score
each question once per candidate using unique project IDs in the top three,
not three chunks of one project. Withdraw a known document and verify that
the service and the final visibility gate both omit it. Count every hosted
query, including probes, toward the 200-query cap for the billing cycle; do not
retry failures automatically. Adopt only if at least three more paraphrases
find the right project, exact-title results do not regress, and no withdrawn
results appear. Record missing service results separately and do not publish
scores without live evidence. Review proposed related links before adding
them; the renderer rechecks both projects' visibility on every request.

Run `node scripts/discovery-retrieval-pilot.mjs --prepare` after copy generation
to verify the visible corpus, compute the existing matcher baseline, and write
reviewable files under the ignored `.wrangler` directory. Upload only the
`upload-only` folder to the private instance. Use the search endpoint, not the
chat endpoint. Record the manifest SHA-256, billing-cycle start, total hosted
query counter, each task ID's ranked project slugs, and the post-withdrawal
ranking as `manifestSha256`, `billingCycleStart`, `hostedQueriesUsed`, `search`,
and `afterWithdrawal`. Use `node scripts/discovery-retrieval-pilot.mjs --score
<manifest.json> <owner-results.json>` to compare. A passing score does not
publish anything.

References checked 2026-12-04: [Google pagination](https://developers.google.com/search/docs/specialty/ecommerce/pagination-and-incremental-page-loading),
[AI search guidance](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide),
[IndexNow protocol](https://www.indexnow.org/documentation),
and [AI Search sources](https://developers.cloudflare.com/ai-search/configuration/data-source/).
