import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { tsImport } from "tsx/esm/api";
import bundle from "../content/public/anish-content.public.v1.json" with { type: "json" };
import { PUBLIC_SITE_ORIGIN } from "../lib/site-constants.ts";

// Freeze the decision set before indexing. A task is one question; several
// chunks from the same project can contribute only one result.
const cohort = {
  "wandb-mcp-server": "Connect an assistant to experiment runs and traces through a tool interface",
  aria: "Resume a streamed conversation safely after changing browser tabs",
  fugue: "Save experiment conditions, traces, and decisions in reusable comparisons",
  "agent-lens-evaluation": "Compare a model judge and investigate which agent failures it missed",
  "your-agent-learned-to-cheat": "A conference lab about spotting when an agent games its scoring rule",
  "wandb-skills": "Reusable guides and a controller to evaluate coding agent skills",
  "wandb-ai-course-curriculum": "Structured lessons covering evaluation, fine-tuning and agent design",
  "evaluating-rag-applications": "A class about measuring retrieval-augmented generation",
  "nvidia-data-flywheel-blueprint": "Use traces and feedback to improve served language models",
  "when-a-plausible-tab-is-wrong-toraneko-evidence-level-analysis": "Diagnose a likely-looking webpage choice against the exact evidence",
};
const bucket = ".wrangler";
const candidateKey = (slug) => `${slug}.md`;
const mode = process.argv[2];
const sha256 = (value) => createHash("sha256").update(value).digest("hex");

async function prepare() {
  const response = await fetch(`${PUBLIC_SITE_ORIGIN}/sitemap.xml`, {
    redirect: "error", signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("Cannot verify the currently published archive.");
  const xml = await response.text();
  const visible = new Set([...xml.matchAll(/<loc>https:\/\/anish-shah-is\.online\/work\/([a-z0-9-]+)<\/loc>/gu)].map((match) => match[1]));
  const { workArchiveRecordsFrom } = await tsImport("../lib/work-index.ts", import.meta.url);
  const { filterWorkArchiveRecords, parseWorkArchiveQuery } = await tsImport("../lib/work-archive-query.ts", import.meta.url);
  const records = workArchiveRecordsFrom(bundle).filter(({ slug }) => visible.has(slug));
  const groups = bundle.workGroups.filter(({ publicationState, slug }) => publicationState === "public" && Object.hasOwn(cohort, slug) && visible.has(slug));
  if (groups.length !== Object.keys(cohort).length) throw new Error("A frozen project is unavailable. Re-review the corpus before running.");
  const items = new Map(bundle.items.map((item) => [item.id, item]));
  const evidence = new Map(bundle.evidence.map((source) => [source.id, source]));
  const documents = groups.map((group) => {
    const references = [...new Set(group.itemIds.flatMap((id) => {
      const item = items.get(id);
      if (item?.publicationState !== "public") return [];
      return item.evidenceIds.flatMap((id) => {
        const source = evidence.get(id);
        return source?.access === "public_web" && source.url?.startsWith("https://") ? [source.url] : [];
      });
    }))].slice(0, 4);
    if (!references.length) throw new Error("A work summary has no public artifact.");
    return {
      slug: group.slug,
      text: `# ${group.title}\n\n${group.summary}\n\n${PUBLIC_SITE_ORIGIN}/work/${group.slug}\n\n${references.join("\n")}\n`,
    };
  });
  const tasks = groups.flatMap(({ slug, title }) => ["exact", "paraphrase"].map((kind) => ({
    id: `${slug}:${kind}`, kind, expected: slug,
    query: kind === "exact" ? title : cohort[slug],
  }))).map((task) => ({
    ...task,
    baseline: filterWorkArchiveRecords(records, parseWorkArchiveQuery({ q: task.query }))
      .slice(0, 3).map(({ slug }) => slug),
  }));
  await mkdir(bucket, { recursive: true });
  const dir = await mkdtemp(path.join(bucket, "discovery-retrieval-review-"));
  const corpusDir = path.join(dir, "upload-only");
  await mkdir(corpusDir);
  const manifest = {
    contentVersion: bundle.contentVersion,
    cycleQueryLimit: 200,
    candidates: documents.map(({ slug, text }) => ({ slug, sha256: sha256(text) })),
    tasks,
    withdraw: { slug: "fugue", query: "Fugue — governed experiments for AI agents" },
  };
  for (const { slug, text } of documents) await writeFile(path.join(corpusDir, candidateKey(slug)), text);
  await writeFile(path.join(dir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  console.log(JSON.stringify({
    result: "prepared only", directory: dir, documents: documents.length, questions: tasks.length,
    baseline: Object.fromEntries(["exact", "paraphrase"].map((kind) => [
      kind, tasks.filter((task) => kind === task.kind && task.baseline.includes(task.expected)).length,
    ])),
  }, null, 2));
}

async function score(manifestPath, resultsPath) {
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const results = JSON.parse(await readFile(resultsPath, "utf8"));
  const { tasks, candidates, withdraw } = manifest;
  const candidateSet = new Set(candidates.map(({ slug }) => slug));
  if (tasks.length !== 20 || candidates.length !== Object.keys(cohort).length ||
      results.manifestSha256 !== sha256(await readFile(manifestPath)) ||
      !/^\d{4}-\d{2}-\d{2}$/u.test(results.billingCycleStart ?? "") ||
      !Number.isSafeInteger(results.hostedQueriesUsed) ||
      results.hostedQueriesUsed < 21 || results.hostedQueriesUsed > 200 ||
      Object.keys(results.search ?? {}).length !== 20 ||
      !Array.isArray(results.afterWithdrawal)) throw new Error("Incomplete or mismatched pilot receipt.");
  if ([...tasks.map(({ id }) => results.search[id]), results.afterWithdrawal].some(
    (ids) => !Array.isArray(ids) || ids.length > 24 || ids.some((id) => !candidateSet.has(id)),
  )) throw new Error("A service result was unavailable or outside the reviewed corpus.");
  const successes = { baseline: { exact: 0, paraphrase: 0 }, hosted: { exact: 0, paraphrase: 0 } };
  const exactRegressions = [];
  for (const task of tasks) {
    const baseline = task.baseline.includes(task.expected);
    const hosted = [...new Set(results.search[task.id])].slice(0, 3).includes(task.expected);
    successes.baseline[task.kind] += Number(baseline);
    successes.hosted[task.kind] += Number(hosted);
    if (task.kind === "exact" && baseline && !hosted) exactRegressions.push(task.id);
  }
  const withdrawnResult = results.afterWithdrawal.includes(withdraw.slug);
  const eligible = successes.hosted.paraphrase >= successes.baseline.paraphrase + 3 &&
    exactRegressions.length === 0 && !withdrawnResult;
  console.log(JSON.stringify({
    results: successes, exactRegressions, withdrawnResult, eligibleForEditorialReview: eligible,
    publication: "none",
  }, null, 2));
}

if (mode === "--prepare" && process.argv.length === 3) await prepare();
else if (mode === "--score" && process.argv.length === 5) await score(process.argv[3], process.argv[4]);
else throw new Error("Usage: node scripts/discovery-retrieval-pilot.mjs --prepare | --score <manifest.json> <owner-results.json>");
