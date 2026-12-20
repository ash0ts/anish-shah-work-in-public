import assert from "node:assert/strict";
import test from "node:test";
import Ajv from "ajv";
import { tsImport } from "tsx/esm/api";
import bundle from "../content/public/anish-content.public.v1.json" with { type: "json" };
import schema from "../docs/architecture/portfolio-context-v1.schema.json" with { type: "json" };

const { lookupPortfolio, parsePortfolioSelector, unavailable } = await tsImport(
  "../lib/server/portfolio-context.ts", import.meta.url,
);
const { applyCopyDeckToBundle } = await tsImport("../lib/copy.ts", import.meta.url);
const { SIDE_PROJECTS, studyHref } = await tsImport("../lib/play-side-projects.ts", import.meta.url);
const { themeFacetDefinitions, workThemesForTopics } = await tsImport("../lib/work-facets.ts", import.meta.url);
const validate = new Ajv({ format: "full" }).compile(schema);
const publicView = applyCopyDeckToBundle(bundle);
const group = publicView.workGroups.find(item => item.slug === "applied-ml-notebooks");
const selector = { kind: "work", id: group.id };

test("each request selects exactly one public kind and one bounded topic or ID", () => {
  assert.deepEqual(parsePortfolioSelector(selector), selector);
  assert.deepEqual(parsePortfolioSelector({ kind: "work", topic: "W&B" }), { kind: "work", topic: "w&b" });
  for (const invalid of [
    {}, null, [], "MCP", { kind: "work" }, { kind: "private", id: group.id },
    { kind: "play", id: group.id }, { ...selector, topic: "agents" },
    { ...selector, prompt: "extra" }, { ...selector, grant: true }, { ...selector, limit: 100 },
    ...["*", "", " ", " a", "abc\n", "a\tb", "a?b", "a#b/c", "a@b.org", "a".repeat(65),
      "ﬃ".repeat(25), "one two three four five six seven"].map(topic => ({ kind: "work", topic })),
  ]) assert.equal(parsePortfolioSelector(invalid), null);
});

test("Work uses visible group copy and never imports raw fields, hidden children or unsafe proof", async () => {
  const item = publicView.items.find(item => group.itemIds.includes(item.id));
  const source = { id: "test", kind: "web_page", access: "public_web", url: "https://evidence.example/post" };
  const member = { ...item, evidenceIds: [source.id], title: "Unlisted child" };
  const lookup = (changes = {}, child = {}, proof = {}, query = selector) => lookupPortfolio({
    ...publicView, workGroups: [{ ...group, ...changes }], items: [{ ...member, ...child }],
    evidence: [{ ...source, ...proof }],
  }, query);
  const current = await lookup();
  assert.ok(validate(current));
  assert.deepEqual(current.items, [{
    ...selector, title: group.shortTitle, summary: group.summary, path: "/work/applied-ml-notebooks",
  }]);
  assert.deepEqual(await lookup({}, {}, {}, { kind: "work", topic: "unlisted child" }), unavailable);
  for (const changes of [
    { publicationState: "private" }, { itemIds: [] }, { slug: "../studio" },
    { shortTitle: "<i>invalid</i>" }, { summary: "untrusted\u202etext" },
    { summary: "https://example.org" }, { summary: "x".repeat(241) }, { shortTitle: "x".repeat(81) },
  ]) assert.deepEqual(await lookup(changes), unavailable);
  for (const changes of [{ publicationState: "private" }, { evidenceIds: [] }]) {
    assert.deepEqual(await lookup({}, changes), unavailable);
  }
  for (const changes of [
    { access: "owner" }, { kind: "profile" }, { kind: "methodology" }, { kind: "internal_record" },
    ...[null, "invalid", "http://example.org", "https://a@b.example/", "https://127.0.0.1/",
      "https://company.slack.com/archives/private", "https://localhost/", "https://raysummit23.anyscale.com/agenda"].map(url => ({ url })),
  ]) assert.deepEqual(await lookup({}, {}, changes), unavailable);
  const summary = group.summary + " — Excludes later work.";
  const revised = await lookup({ summary });
  assert.equal(revised.items[0].summary, summary);
  assert.notEqual(current.snapshot_id, revised.snapshot_id);
  assert.equal((await lookup({}, { title: "Different child" })).snapshot_id, current.snapshot_id);
});

test("Work recognizes the same topic facets as the archive and never falls back to entities", async () => {
  for (const { id, label } of themeFacetDefinitions) {
    const find = topic => lookupPortfolio(publicView, parsePortfolioSelector({ kind: "work", topic }));
    const byId = await find(id);
    assert.deepEqual((await find(label)).items, byId.items);
    for (const result of byId.items ?? []) {
      const record = publicView.workGroups.find(group => group.id === result.id);
      assert.ok(workThemesForTopics(record.topics).includes(id));
    }
    if (id === "agent-systems") assert.equal(byId.items.length, 3);
  }
  assert.deepEqual(await lookupPortfolio({ ...publicView, workGroups: [] }, { kind: "work", topic: "agents" }), unavailable);
});

test("public study names and sections find their reviewed parent signs", async () => {
  for (const [topic, ids] of [
    ["fieldwork", ["cedar", "eco"]], ["sound", ["tab-to-pitch", "toraneko"]],
    ["guitar", ["tab-to-pitch", "toraneko"]], ["motion", ["flowblock"]],
    ["experiments", ["quizumi", "etch", "commander"]], ["preservation", ["myrient"]],
    ["Music & Practice", ["tab-to-pitch", "toraneko"]], ["Moving Pictures", ["flowblock"]],
    ["Graphic Arts", ["etch"]], ["Language", ["quizumi"]], ["Games", ["myrient", "commander"]],
    ["orbit", ["flowblock"]], ["Boxjack", ["commander"]], ["Sunrise", ["etch"]],
    ["Nihongo Partner", ["quizumi"]], ["GI Scenario Studio", ["cedar"]],
    ["Ridgeway", ["eco"]], ["Myrient Memorial", ["myrient"]],
  ]) {
    const result = await lookupPortfolio(publicView, parsePortfolioSelector({ kind: "play", topic }));
    assert.deepEqual(result.items?.map(item => item.id), ids.map(id => "play:" + id), topic);
  }
  const work = await lookupPortfolio(publicView, { kind: "work", id: "group:standalone:wk-fp-0099" });
  assert.equal(work.items[0].title, "Toraneko guitar tabs");
  assert.doesNotMatch(work.items[0].summary, /browser/i);
});

test("only the nine reviewed primary examples can be discovered, with exact paths and closed envelopes", async () => {
  assert.ok(validate(unavailable));
  assert.equal(validate({ ...unavailable, reason: "withdrawn" }), false);
  const reviewed = new Set([
    "quizumi", "tab-to-pitch", "flowblock", "etch", "toraneko", "myrient", "cedar", "commander", "eco",
  ]);
  assert.deepEqual(SIDE_PROJECTS.filter(project => !reviewed.has(project.id)).map(project => project.id),
    ["reabd", "naviwatch", "pedal-partner", "home-pi"]);
  for (const project of SIDE_PROJECTS) {
    const input = { kind: "play", id: `play:${project.id}` };
    const packet = await lookupPortfolio(publicView, input);
    assert.ok(validate(packet), JSON.stringify(validate.errors));
    if (!reviewed.has(project.id)) {
      assert.deepEqual(packet, unavailable, project.id);
      for (const topic of new Set([project.id, project.id.replaceAll("-", " "), ...project.studies])) {
        assert.deepEqual(await lookupPortfolio(publicView, { kind: "play", topic }), unavailable, topic);
      }
      continue;
    }
    const [item] = packet.items;
    assert.equal(packet.items.length, 1);
    assert.equal(item.path, studyHref(project.studies[0]));
    assert.equal(item.id, input.id);
    for (const change of [
      { path: "/play?view=directory&rooftop=cedar-trace#rooftop" }, { path: "/play/projects/../studio" },
      { path: "https://example.org" }, { kind: "work" }, { activity: "visited" }, { title: "<b>" },
    ]) assert.equal(validate({ ...packet, items: [{ ...item, ...change }] }), false);
  }
  for (const id of ["namecode", "three-keys", "orbit", "spotify", "rig", "travel", "future"]) {
    assert.deepEqual(await lookupPortfolio(publicView, { kind: "play", id: `play:${id}` }), unavailable);
  }
});
