import { createHash } from "node:crypto";
import bundle from "../../content/public/anish-content.public.v1.json" with { type: "json" };

export function fixtureRow(hidden = false) {
  const records = [
    ...bundle.items.map((item) => ({ ...item, recordType: item.type })),
    ...bundle.workGroups.map((group) => ({ ...group, recordType: "work_group" })),
    ...bundle.metrics.filter((metric) => "displayValue" in metric).map((metric) => ({ ...metric, recordType: "metric", title: `${metric.displayValue} ${metric.label}`, summary: metric.qualifier })),
    ...bundle.narratives.map((narrative) => ({ ...narrative, recordType: "narrative", summary: narrative.body })),
  ].filter((record) => record.publicationState === "public" && (!hidden || record.slug !== "wandb-mcp-server")).map((record, index) => ({
    id: record.id, recordType: record.recordType, slug: record.slug ?? null,
    title: record.title, summary: record.summary ?? "", approvedPublicWording: "", caveat: "",
    featured: false, sortOrder: index, verificationState: record.verificationState ?? "verified",
    evidenceAccess: "public_web", publicPayload: {},
  }));
  const canonical = { schemaVersion: "1.1", baseContentVersion: bundle.contentVersion, records };
  const contentHash = createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
  return { contentHash, snapshotJson: JSON.stringify({ ...canonical, contentHash, publishedAt: "2026-11-15T00:00:00.000Z" }) };
}
