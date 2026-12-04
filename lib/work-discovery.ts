import type { AnishContentBundle } from "@/types/content";
import { publicWorkGroupsFrom } from "@/lib/work-groups";

const mcp = "wandb-mcp-server";
const aria = "aria";
const fugue = "fugue";
const lens = "agent-lens-evaluation";
const lab = "your-agent-learned-to-cheat";

// Editorial recommendations only. They do not assert affiliation, a new
// artifact, or a dependency between the projects.
const related: Readonly<Record<string, readonly string[]>> = {
  [mcp]: [aria, fugue],
  [aria]: [mcp, fugue, lens],
  [fugue]: [aria, lens, lab],
  [lens]: [fugue, lab],
  [lab]: [lens, fugue],
};

export function visibleDiscoveryLinks(
  bundle: AnishContentBundle,
  surface: "about" | "sources" | "related",
  slug = "",
) {
  const slugs = surface === "about"
    ? [mcp, aria, lab]
    : surface === "sources" ? [mcp, aria, fugue, lens, lab] : related[slug] ?? [];
  if (slugs.length === 0) return [];
  const visible = new Map(publicWorkGroupsFrom(bundle).map((group) => [group.slug, group]));
  return slugs.flatMap((key) => {
    const group = visible.get(key);
    return group
      ? [{ href: `/work/${encodeURIComponent(group.slug)}`, title: group.shortTitle || group.title }]
      : [];
  });
}
