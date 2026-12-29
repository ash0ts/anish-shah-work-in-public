import assert from "node:assert/strict";
import test from "node:test";
import { tsImport } from "tsx/esm/api";
import publicBundle from "../content/public/anish-content.public.v1.json" with {
  type: "json",
};
import manifest from "../content/presentation/work-organizations.v1.json" with {
  type: "json",
};

const {
  contextualWorkOrganizationMarksFrom,
  parseWorkOrganizationManifest,
  partnerNamesFrom,
  validateWorkOrganizationManifest,
  workOrganizationLabelForId,
  workOrganizationMarksFrom,
  workOrganizationSectionsFrom,
} = await tsImport("../lib/work-organizations.ts", import.meta.url);
const { workArchiveRecordsFrom } = await tsImport(
  "../lib/work-index.ts",
  import.meta.url,
);
const {
  filterWorkArchiveRecords,
  parseWorkArchiveQuery,
  workOrganizationFilterLabel,
} = await tsImport("../lib/work-archive-query.ts", import.meta.url);

test("the curated organization contract resolves the reviewed employers, contributors and hosts", () => {
  const parsed = validateWorkOrganizationManifest(publicBundle);
  const resolved = workOrganizationMarksFrom(publicBundle);
  const sections = workOrganizationSectionsFrom(publicBundle);

  assert.equal(parsed.marks.length, 42);
  assert.equal(resolved.length, parsed.marks.length);
  assert.deepEqual(
    sections.map(({ id, marks }) => [id, marks.length]),
    [
      ["built-at", 2],
      ["contributed-to", 3],
      ["presented-with-or-at", 37],
    ],
  );
  assert(resolved.every(({ projectCount }) => projectCount > 0));
  assert.deepEqual(
    resolved.filter(({ logo }) => logo !== null).map(({ id }) => id),
    [
      "weights-biases",
      "hugging-face",
      "mlops-world",
      "datatalksclub",
      "ai-tinkerers",
    ],
  );
  assert.equal(
    resolved.find(({ id }) => id === "langchain")?.logo,
    null,
    "A mark without a verifiable raw asset keeps the fallback",
  );
  assert.equal(
    resolved.find(({ id }) => id === "weights-biases")?.projectCount,
    68,
  );
  assert.equal(
    resolved.find(({ id }) => id === "google-cloud")?.projectCount,
    7,
  );
});

test("every declared project intersects the mark's reviewed source organizations", () => {
  const groups = new Map(
    publicBundle.workGroups.map((group) => [group.id, group]),
  );

  for (const mark of manifest.marks) {
    const sourceIds = new Set(mark.sourceOrganizationIds);
    for (const groupId of mark.workGroupIds) {
      const group = groups.get(groupId);
      assert(group, `${mark.id} references missing ${groupId}`);
      assert(
        group.organizationIds.some((id) => sourceIds.has(id)),
        `${mark.id} has no organization evidence for ${groupId}`,
      );
    }
  }
});

test("strict validation rejects missing evidence and duplicate presentation identity", () => {
  const unsupported = structuredClone(manifest);
  unsupported.marks.find(({ id }) => id === "langchain").workGroupIds = [
    "group:products:gpt-engineer",
  ];
  assert.throws(
    () => validateWorkOrganizationManifest(publicBundle, unsupported),
    /work_organization_evidence_missing:langchain/u,
  );

  const duplicate = structuredClone(manifest);
  duplicate.marks[1].featuredOrder = duplicate.marks[0].featuredOrder;
  assert.throws(
    () => parseWorkOrganizationManifest(duplicate),
    /work_organization_manifest_duplicate/u,
  );
});

test("every directory filter returns exactly its advertised projects, even for legacy ecosystem IDs", () => {
  const records = workArchiveRecordsFrom(publicBundle);
  for (const mark of workOrganizationMarksFrom(publicBundle)) {
    const results = filterWorkArchiveRecords(
      records,
      parseWorkArchiveQuery({ organization: mark.id }),
    );
    assert.deepEqual(
      results.map(({ id }) => id).sort(),
      [...mark.workGroupIds].sort(),
      mark.id,
    );
    assert(
      results.every(({ organizationMarkIds }) =>
        organizationMarkIds.includes(mark.id),
      ),
      mark.id,
    );
  }
});

test("repeat workshops and academic hosts retain one project per topic", () => {
  const marks = new Map(
    workOrganizationMarksFrom(publicBundle).map((mark) => [mark.id, mark]),
  );
  assert.deepEqual(marks.get("fully-connected").workGroupIds, [
    "group:standalone:oc-fp-0015",
    "group:talks:architecting-agents",
    "group:standalone:oc-fp-0042",
    "group:portfolio:your-agent-learned-to-cheat",
  ]);
  for (const id of ["weights-biases", "coreweave"]) {
    assert.equal(marks.get(id).group, "built-at");
    assert.deepEqual(marks.get(id).secondaryGroups, ["presented-with-or-at"]);
    assert(marks.get(id).workGroupIds.includes("group:standalone:wk-fp-0161"));
  }
  assert.deepEqual(marks.get("neurips").workGroupIds, ["group:portfolio:openfold-neurips"]);
  for (const id of ["university-of-waterloo", "national-university-of-singapore"]) {
    assert.deepEqual(marks.get(id).workGroupIds, [
      "group:portfolio:university-ml-competitions",
    ]);
  }
  for (const id of [
    "uc-berkeley",
    "georgetown-university",
    "nyu",
    "columbia-university",
    "norquest-college",
    "ibm",
  ]) {
    assert.deepEqual(marks.get(id).workGroupIds, [
      "group:portfolio:guest-ml-teaching",
    ]);
  }
});

test("legacy raw organization and ecosystem query values remain compatible", () => {
  const records = workArchiveRecordsFrom(publicBundle);
  const rawResults = filterWorkArchiveRecords(
    records,
    parseWorkArchiveQuery({
      organization: "org:google-cloud-github",
    }),
  );
  assert.deepEqual(rawResults.map(({ id }) => id), [
    "group:standalone:ar-fp-0183",
  ]);

  const ecosystemResults = filterWorkArchiveRecords(
    records,
    parseWorkArchiveQuery({ organization: "google" }),
  );
  assert(ecosystemResults.length > 0);
  assert(
    ecosystemResults.every(({ organizationNames }) =>
      organizationNames.some((name) => /google/iu.test(name)),
    ),
  );
});

test("hidden WorkGroups disappear from mark counts and archive records", () => {
  const hiddenBundle = structuredClone(publicBundle);
  const hiddenId = "group:standalone:ar-fp-0183";
  hiddenBundle.workGroups.find(({ id }) => id === hiddenId).publicationState =
    "hidden";

  const google = workOrganizationMarksFrom(hiddenBundle).find(
    ({ id }) => id === "google-cloud",
  );
  assert(google);
  assert.equal(google.projectCount, 6);
  assert(!google.workGroupIds.includes(hiddenId));
  assert(!workArchiveRecordsFrom(hiddenBundle).some(({ id }) => id === hiddenId));
});

test("contextual marks use the complete filtered scope and retain a selected mark", () => {
  const records = workArchiveRecordsFrom(publicBundle);
  const allMarks = workOrganizationMarksFrom(publicBundle);
  const selected = allMarks.at(-1);
  assert(selected);

  const context = contextualWorkOrganizationMarksFrom(
    publicBundle,
    records,
    selected.id,
  );
  assert.equal(context.matchingMarkCount, allMarks.length);
  assert.equal(context.marks.length, 6);
  assert(context.marks.some(({ id }) => id === selected.id));
  assert(
    context.marks.every(({ projectCount, workGroupIds }) =>
      projectCount === workGroupIds.length,
    ),
  );

  const yearScope = filterWorkArchiveRecords(
    records,
    parseWorkArchiveQuery({ year: "2024" }),
  );
  const yearIds = new Set(yearScope.map(({ id }) => id));
  const yearContext = contextualWorkOrganizationMarksFrom(
    publicBundle,
    yearScope,
    null,
  );
  assert(yearContext.marks.length <= 6);
  assert(
    yearContext.marks.every(({ workGroupIds }) =>
      workGroupIds.every((id) => yearIds.has(id)),
    ),
  );
  assert.deepEqual(
    yearContext.marks.map(({ projectCount }) => projectCount),
    yearContext.marks
      .map(({ projectCount }) => projectCount)
      .toSorted((left, right) => right - left),
  );

  const selectedScope = filterWorkArchiveRecords(
    records,
    parseWorkArchiveQuery({ organization: selected.id }),
  );
  const selectedScopeIds = new Set(selectedScope.map(({ id }) => id));
  const selectedContext = contextualWorkOrganizationMarksFrom(
    publicBundle,
    selectedScope,
    selected.id,
  );
  assert(selectedContext.marks.some(({ id }) => id === selected.id));
  assert(
    selectedContext.marks.every(({ workGroupIds }) =>
      workGroupIds.every((id) => selectedScopeIds.has(id)),
    ),
  );
});

test("curated organization IDs produce reviewed human-readable labels", () => {
  assert.equal(workOrganizationLabelForId("google-cloud"), "Google Cloud");
  assert.equal(workOrganizationFilterLabel("google-cloud"), "Google Cloud");
  assert.equal(
    workOrganizationFilterLabel("org:google-cloud-github"),
    "Org:Google Cloud Github",
  );
  assert.equal(workOrganizationLabelForId("github"), undefined);
});

test("project pages name each partner once and in full", () => {
  assert.deepEqual(
    partnerNamesFrom([
      "Class Central",
      "Fully Connected / W&B",
      "Google Cloud + W&B",
      "Weights & Biases",
    ]),
    ["Fully Connected", "Weights & Biases", "Google Cloud"],
  );
  assert.deepEqual(
    partnerNamesFrom(["Weights & Biases", "Weights & Biases / GitHub"]),
    ["Weights & Biases"],
  );
  // A pull request to another company's repository is not a partnership.
  assert.deepEqual(partnerNamesFrom(["OpenAI / GitHub"]), ["OpenAI on GitHub"]);
  assert.deepEqual(partnerNamesFrom(["GitHub"]), ["GitHub"]);
  assert.deepEqual(partnerNamesFrom([]), []);

  const names = new Map(
    publicBundle.organizations.map(({ id, name }) => [id, name]),
  );
  for (const group of publicBundle.workGroups) {
    const partners = partnerNamesFrom(
      group.organizationIds.map((id) => names.get(id)),
    );
    assert.ok(partners.length, group.slug);
    assert.equal(new Set(partners).size, partners.length, group.slug);
    for (const partner of partners) {
      assert.doesNotMatch(partner, / [/+] |\bW&B\b/, group.slug);
    }
  }
});
