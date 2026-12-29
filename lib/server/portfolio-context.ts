import type { AnishContentBundle, EvidenceSource } from "../../types/content";
import { projectGroups, studyCopy } from "../play-project-copy";
import { SITE_COPY, workGroupCopyFor } from "../copy";
import { SIDE_PROJECTS, studyHref, type SideProject } from "../play-side-projects";
import { isKnownUnavailablePublicUrl } from "../public-url-health";
import { themeFacetDefinitions, workThemesForTopics, type ThemeFacetId } from "../work-facets";
import { publicWorkGroupsFrom } from "../work-groups";
import { validatePublicProjection } from "./editorial-policy";

type Kind = "work" | "play";
type Selector = { kind: Kind } & ({ id: string } | { topic: string });
type Item = { kind: Kind; id: string; title: string; summary: string; path: string };

const envelope = { type: "portfolio.context", version: 1, audience: "public" } as const;
export const unavailable = { ...envelope, status: "unavailable" } as const;

const ids = {
  work: /^group:[a-z0-9][a-z0-9._:-]+$/,
  play: /^play:[a-z0-9-]+$/,
};

// Explicit release review. Adding a sign, moving it or adding a supporting
// study must never silently grant a new agent destination.
const approvedStudies = {
  quizumi: "at-the-station",
  "tab-to-pitch": "chord-positions",
  flowblock: "hero-hold",
  etch: "sunrise",
  toraneko: "drop-d",
  myrient: "psp-listings",
  cedar: "cedar-trace",
  commander: "lantern-crew",
  eco: "ridgeway",
  reabd: null,
  naviwatch: null,
  "pedal-partner": null,
  "home-pi": null,
} as const satisfies { [P in SideProject as P["id"]]: P["studies"][0] | null };

export function parsePortfolioSelector(input: unknown): Selector | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const { kind, id, topic } = input as Record<string, unknown>;
  if (!Object.hasOwn(input, "kind") || (kind !== "work" && kind !== "play") ||
      Object.keys(input).length !== 2) return null;
  if (Object.hasOwn(input, "id") && typeof id === "string" &&
      id.length <= 96 && ids[kind].test(id)) return { kind, id };
  if (!Object.hasOwn(input, "topic") || typeof topic !== "string") return null;
  const normalized = topic.normalize("NFKC").toLowerCase();
  if (normalized.length < 2 || normalized.length > 64 ||
      !/^[\p{L}\p{N}][\p{L}\p{N} &+#-]*$/u.test(normalized) ||
      normalized.trim() !== normalized || normalized.split(/ +/).length > 6) return null;
  return { kind, topic: normalized };
}

function eligibleText(text: string, limit: number) {
  return text.length > 0 && text.length <= limit && text.trim() === text &&
    !/[\p{Cc}\p{Cf}<>]|:\/\//u.test(text) && validatePublicProjection(text).ok;
}

// Inspect only Git-reviewed evidence metadata. Never fetch a candidate URL.
function publicArtifact(source: EvidenceSource) {
  if (source.access !== "public_web" ||
      !["web_page", "repository", "video"].includes(source.kind) ||
      !source.url?.startsWith("https://") ||
      isKnownUnavailablePublicUrl(source.url) ||
      !validatePublicProjection(source.url).ok) return false;
  const url = URL.parse(source.url);
  if (!url || url.username || url.password || url.port) return false;
  const host = url.hostname.replace(/\.$/, "");
  return host.includes(".") && !/\.(?:\d+|local|internal|localhost|ts\.net)$/i.test(host);
}

// Topic names from before the labels were simplified. Agents may still send them.
const formerTopicNames: Record<ThemeFacetId, string> = {
  "foundation-models": "foundation models",
  "ml-systems-infrastructure": "ml systems & infrastructure",
  "open-source-ecosystems": "open-source ecosystems",
  "evaluation-observability": "evaluation & observability",
  "agent-systems": "agent systems",
  "education-community": "education & community",
  "retrieval-knowledge-systems": "retrieval & knowledge systems",
  "applied-ml": "applied ml",
};

function workCandidates(bundle: AnishContentBundle, selector: Selector) {
  const theme = "topic" in selector && themeFacetDefinitions.find(
    ({ id, label }) => id === selector.topic || label.toLowerCase() === selector.topic ||
      formerTopicNames[id] === selector.topic,
  );
  const evidence = new Set(bundle.evidence.filter(publicArtifact).map(source => source.id));
  const supported = new Set(bundle.items.filter(item =>
    item.publicationState === "public" && item.evidenceIds.some(id => evidence.has(id)),
  ).map(item => item.id));
  const names = new Map(bundle.organizations.map(org => [org.id, org.name]));
  return publicWorkGroupsFrom(bundle).flatMap(group => {
    if (!group.itemIds.some(id => supported.has(id)) ||
        !/^[a-z0-9-]+$/.test(group.slug)) return [];
    if (theme && !workThemesForTopics(group.topics).includes(theme.id)) return [];
    const item: Item = {
      kind: "work", id: group.id, title: group.shortTitle, summary: group.summary,
      path: `/work/${group.slug}`,
    };
    const topics = theme ? [theme.id, theme.label] : [
      group.title, group.roleSummary, ...group.topics,
      ...group.organizationIds.map(id => names.get(id)),
      ...(workGroupCopyFor(group.id)?.skills ?? []),
    ];
    return [{ item, topics }];
  });
}

// Search only the reviewed public names and subjects. Companion studies
// resolve to their parent sign, with no new URL or ID in the v1 protocol.
// Preserve the former Experiments topic across the print, language and games groups.
const subjects = {
  quizumi: "Japanese language subtitles experiments",
  "tab-to-pitch": "music guitar tabs fretboard",
  toraneko: "music guitar tabs transcription",
  flowblock: "filmmaking cinematography storyboard",
  cedar: "stormwater green infrastructure",
  eco: "ecology connectivity",
  etch: "typography generative art experiments",
  reabd: "music video TouchDesigner",
  naviwatch: "watch speech timing",
  "pedal-partner": "guitar practice",
  "home-pi": "household alerts",
  commander: "tabletop games experiments",
  myrient: "games archive catalog",
} satisfies Record<SideProject["id"], string>;

function playCandidates() {
  return SIDE_PROJECTS.flatMap(({ id, studies }) => {
    if (approvedStudies[id] !== studies[0]) return [];
    const item: Item = {
      kind: "play", id: `play:${id}`, path: studyHref(studies[0]),
      title: SITE_COPY.play[`side-project-${id}-name`],
      summary: SITE_COPY.play[`side-project-${id}-summary`],
    };
    const section = projectGroups.find(group => group.studies.some(study => study === studies[0]));
    const topics = [id, section?.id, section?.name, subjects[id], ...studies.flatMap(study => {
      const { title, tool } = studyCopy(study);
      return [study, study.replaceAll("-", " "), title, tool];
    })];
    return [{ item, topics }];
  });
}

/** Input must already have passed the current public visibility selector. */
export async function lookupPortfolio(bundle: AnishContentBundle, selector: Selector) {
  const candidates = selector.kind === "work" ? workCandidates(bundle, selector) : playCandidates();
  const matches = new Map<string, Item>();
  for (const { item, topics } of candidates) {
    if (!ids[item.kind].test(item.id) || item.id.length > 96 || item.path.length > 160 ||
        !eligibleText(item.title, 80) || !eligibleText(item.summary, 240)) continue;
    if ("id" in selector) {
      if (item.id !== selector.id) continue;
    } else {
      const text = [item.title, item.summary, ...topics].join(" ").normalize("NFKC").toLowerCase();
      if (!selector.topic.split(/ +/).every(word => text.includes(word))) continue;
    }
    matches.set(item.id, item);
  }
  if (!matches.size) return unavailable;
  // Prefer an exact title, then retain the current archive or room order.
  const ordered = [...matches.values()];
  if ("topic" in selector) {
    const exact = (item: Item) => Number(item.title.toLowerCase() === selector.topic);
    ordered.sort((a, b) => exact(b) - exact(a));
  }
  const items = ordered.slice(0, 3);
  // Fingerprint only the v1 response data. Changes to other records, including
  // withdrawn entries, must not be observable via a global publication hash.
  const bytes = new TextEncoder().encode(JSON.stringify({ ...envelope, items }));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const checked = Date.now();
  return {
    ...envelope, status: "available" as const, items,
    snapshot_id: Array.from(digest, b => b.toString(16).padStart(2, "0")).join(""),
    checked_at: new Date(checked).toISOString(),
    expires_at: new Date(checked + 60_000).toISOString(),
  };
}
