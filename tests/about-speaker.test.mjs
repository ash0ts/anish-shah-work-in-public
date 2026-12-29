import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { tsImport } from "tsx/esm/api";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const {
  aboutSpeakerProfileFrom,
  parseSpeakerProfileManifest,
  speakerProfileManifest,
} = await tsImport("../lib/about-speaker.ts", import.meta.url);
const { workArchiveRecordsFrom } = await tsImport(
  "../lib/work-index.ts",
  import.meta.url,
);
const { workFacetsForRecord } = await tsImport(
  "../lib/work-facets.ts",
  import.meta.url,
);

const publicBundle = JSON.parse(
  await readFile(
    path.join(root, "content/public/anish-content.public.v1.json"),
    "utf8",
  ),
);

test("the speaker manifest is closed to the reviewed bucket and topics", () => {
  assert.deepEqual(speakerProfileManifest, {
    schemaVersion: "1.0",
    bucketId: "talks-programs",
    topicIds: [
      "agent-systems",
      "evaluation-observability",
      "foundation-models",
      "ml-systems-infrastructure",
    ],
  });

  for (const value of [
    null,
    { ...speakerProfileManifest, bucketId: "products-open-source" },
    {
      ...speakerProfileManifest,
      topicIds: [...speakerProfileManifest.topicIds].reverse(),
    },
    { ...speakerProfileManifest, route: "/speaker" },
  ]) {
    assert.throws(
      () => parseSpeakerProfileManifest(value),
      /speaker_profile_manifest_invalid/u,
    );
  }
});

test("the speaker profile resolves reviewed labels and filtered Work links", () => {
  assert.deepEqual(aboutSpeakerProfileFrom(publicBundle), {
    bucketId: "talks-programs",
    workHref: "/work?bucket=talks-programs#work-index",
    topics: [
      {
        id: "agent-systems",
        label: "AI agents",
        description:
          "Tools, MCP, multi-step workflows, and the ways agents fail.",
        href: "/work?topic=agent-systems#work-index",
      },
      {
        id: "evaluation-observability",
        label: "Evaluation & tracing",
        description:
          "Test sets, LLM judges, human review, and traces that show why a run failed.",
        href: "/work?topic=evaluation-observability#work-index",
      },
      {
        id: "foundation-models",
        label: "LLMs & fine-tuning",
        description:
          "Prompting, retrieval, and fine-tuning open and hosted models.",
        href: "/work?topic=foundation-models#work-index",
      },
      {
        id: "ml-systems-infrastructure",
        label: "MLOps",
        description:
          "Experiment tracking, reproducible training, model management, and deployment.",
        href: "/work?topic=ml-systems-infrastructure#work-index",
      },
    ],
  });
});

const teachingBuckets = new Set(["courses-learning", "talks-programs"]);

test("teaching topics disappear when their supporting Work is not public", () => {
  const supportingAgentIds = new Set(
    workArchiveRecordsFrom(publicBundle)
      .filter(
        (record) =>
          teachingBuckets.has(record.bucket) &&
          workFacetsForRecord(record).theme.includes("agent-systems"),
      )
      .map((record) => record.id),
  );
  assert.ok(supportingAgentIds.size > 0, "the fixture should ground agent systems");

  const hiddenBundle = structuredClone(publicBundle);
  hiddenBundle.workGroups = hiddenBundle.workGroups.map((group) =>
    supportingAgentIds.has(group.id)
      ? { ...group, publicationState: "hidden" }
      : group,
  );

  const profile = aboutSpeakerProfileFrom(hiddenBundle);
  assert.equal(
    profile.topics.some(({ id }) => id === "agent-systems"),
    false,
  );
});

test("the teaching topics close when no course, talk, or program remains public", () => {
  const hiddenBundle = structuredClone(publicBundle);
  hiddenBundle.workGroups = hiddenBundle.workGroups.map((group) =>
    teachingBuckets.has(group.bucket)
      ? { ...group, publicationState: "hidden" }
      : group,
  );

  assert.deepEqual(aboutSpeakerProfileFrom(hiddenBundle).topics, []);
});
