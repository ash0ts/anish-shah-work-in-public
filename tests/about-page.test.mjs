import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PUBLIC_SITE_ORIGIN } from "../lib/site-constants.ts";

test("the business card QR points to the canonical homepage with its trailing slash", async () => {
  const svg = await readFile(new URL("../public/assets/card/portfolio.svg", import.meta.url));
  // Apple Vision independently decoded this SVG's rendered pixels. Recheck before repinning.
  assert.equal(`${PUBLIC_SITE_ORIGIN}/`, "https://anish-shah-is.online/");
  assert.match(svg.toString("utf8"), /viewBox="0 0 37 37"/u);
  assert.equal(
    createHash("sha256").update(svg).digest("hex"),
    "994dbedae85eb3138b1a40f4cdf54ace8c321d8ca8a89d8a76f91719349a0702",
  );
});

test("the About career manifest declares one official mark and two reviewed fallbacks", async () => {
  const manifest = JSON.parse(
    await readFile(
      new URL("../content/presentation/career.v1.json", import.meta.url),
      "utf8",
    ),
  );
  assert.deepEqual(
    manifest.phases.map(({ id, period, organization, mark }) => ({
      id,
      period,
      organization,
      mark: mark.kind,
    })),
    [
      {
        id: "weights-and-biases",
        period: "2021–Now",
        organization: "Weights & Biases",
        mark: "official",
      },
      {
        id: "sap-and-brilliant-hire",
        period: "2017–2021",
        organization: "SAP & Brilliant Hire by SAP",
        mark: "typographic",
      },
      {
        id: "temple-university",
        period: "2016–2019",
        organization: "Temple University",
        mark: "typographic",
      },
    ],
  );
  assert(
    manifest.phases.every(({ mark }) =>
      mark.kind === "official"
        ? mark.brandAssetId === "weights-biases"
        : mark.brandAssetId === null,
    ),
  );
});

test("the About source deck excludes resume-level contact and credential detail", async () => {
  const source = await readFile(
    new URL("../content/copy/pages/about.md", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(source, /\/Users\/|Profile\.pdf|mailto:/iu);
  assert.doesNotMatch(source, /\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b/u);
  assert.doesNotMatch(source, /\b\d{3}[-.)\s]+\d{3}[-.\s]+\d{4}\b/u);
  assert.doesNotMatch(source, /credential\s+id|certificate\s+id|street\s+address/iu);
});

test("the About copy deck carries one bounded, copyable speaker profile", async () => {
  const source = await readFile(
    new URL("../content/copy/pages/about.md", import.meta.url),
    "utf8",
  );
  assert.match(source, /## speaker-eyebrow\nFor event organizers/u);
  assert.match(
    source,
    /## speaker-heading\nRead speaker profile/u,
  );
  assert.match(
    source,
    /## speaker-bio\nAnish Shah builds AI systems and teaches people how to build, test, and run their own\. He works at Weights & Biases, part of CoreWeave, on tools for AI agents and ways to evaluate them\.\n\nHe has taught courses on prompting, evaluation, and agent engineering, and given guest lectures at UC Berkeley, Georgetown, NYU, and Columbia\. He also leads workshops for developers, students, and executives\. Before W&B, he worked on analytics, recommendation systems, and production machine learning at SAP\. He started out teaching programming at Temple University\.(?:\n|$)/u,
  );
  assert.match(
    source,
    /## speaker-topic-agent-systems\nAI agents/u,
  );
  assert.match(
    source,
    /## speaker-topic-agent-systems-description\nTools, MCP, multi-step workflows, and the ways agents fail\.(?:\n|$)/u,
  );
  assert.match(
    source,
    /## speaker-topic-evaluation-observability\nEvaluation & tracing/u,
  );
  assert.match(
    source,
    /## speaker-topic-evaluation-observability-description\nTest sets, LLM judges, human review, and traces that show why a run failed\.(?:\n|$)/u,
  );
  assert.match(
    source,
    /## speaker-topic-foundation-models\nLLMs & fine-tuning/u,
  );
  assert.match(
    source,
    /## speaker-topic-foundation-models-description\nPrompting, retrieval, and fine-tuning open and hosted models\.(?:\n|$)/u,
  );
  assert.match(
    source,
    /## speaker-topic-ml-systems-infrastructure\nMLOps/u,
  );
  assert.match(
    source,
    /## speaker-topic-ml-systems-infrastructure-description\nExperiment tracking, reproducible training, model management, and deployment\.(?:\n|$)/u,
  );
  assert.match(source, /## speaker-copy-cta\nCopy speaker profile/u);
  assert.match(source, /## speaker-work-cta\nBrowse talks and workshops/u);
  assert.match(source, /## speaker-linkedin-cta\nContact on LinkedIn/u);
});

test("About reads as a general introduction: present work, teaching, then career", async () => {
  const source = await readFile(
    new URL("../content/copy/pages/about.md", import.meta.url),
    "utf8",
  );
  assert.match(
    source,
    /## body\nAt Weights & Biases, part of CoreWeave, I work on AI agents, evaluation, fine-tuning, and MLOps\. Since 2021 I’ve taught machine learning and AI to engineers, students, and executives\.(?:\n|$)/u,
  );
  assert.match(
    source,
    /## teaching-summary\nOnline courses, guest lectures at UC Berkeley, Georgetown, NYU, and Columbia, and hands-on workshops at conferences and community events\.(?:\n|$)/u,
  );
  assert.match(source, /## career-heading\nExperience/u);
  assert.match(
    source,
    /## career-summary\nThe path wasn’t especially tidy, but the same problem kept showing up: making complex technical systems easier to inspect, improve, and use\.(?:\n|$)/u,
  );
  // Individual products belong in Work. About names the subjects, not the releases.
  assert.doesNotMatch(source, /ARIA|Fugue|Agent Lens|Learned to Cheat|MCP Server/u);
});
