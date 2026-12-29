import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { publicBundle } from "@/lib/content";
import { SITE_COPY, workGroupCopyFor } from "@/lib/copy";
import { splitMetricHistory } from "@/lib/metric-history";
import { SupportingDisclosureBehavior } from "@/components/SupportingDisclosureBehavior";
import { isKnownUnavailablePublicUrl } from "@/lib/public-url-health";
import {
  findWorkGroupBySlugFrom,
  publicWorkGroupsFrom,
  workBuckets,
  workGroupForEntityFrom,
  workGroupPeriodLabel,
} from "@/lib/work-groups";
import {
  findEntityBySlugFrom,
  findItemBySlugFrom,
  getPublicContentView,
  publicMetricsFrom,
} from "@/lib/server/public-content";
import {
  humanizeWorkFilter,
  parseWorkArchiveQuery,
  workArchiveHref,
} from "@/lib/work-archive-query";
import {
  workFacetsForRecord,
  workThemeFacetLabel,
} from "@/lib/work-facets";
import { workArchiveRecordsFrom } from "@/lib/work-index";
import { relatedProjectLinks } from "@/lib/work-discovery";
import { partnerNamesFrom } from "@/lib/work-organizations";
import { requestCspNonce } from "@/lib/server/csp";
import {
  absoluteSiteUrl,
  publicPageMetadata,
  projectPersonRelationship,
  safeJsonLd,
  workMetadataDescription,
} from "@/lib/seo";
import type {
  AnishContentBundle,
  CanonicalEntity,
  ContentDate,
  EvidenceSource,
  PortfolioItem,
  WorkGroup,
} from "@/types/content";
import styles from "./case.module.css";

export const dynamic = "force-dynamic";

type WorkDetailProps = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return workArchiveRecordsFrom(publicBundle).map((record) => ({
    slug: record.slug,
  }));
}

async function resolveGroup(slug: string) {
  const { bundle } = await getPublicContentView();
  const exactGroup = bundle.workGroups.find(
    (group) =>
      group.slug === slug && group.publicationState === "public",
  );
  if (exactGroup) {
    return {
      bundle,
      group: exactGroup,
      legacyAnchor: null as string | null,
      fallbackQuery: null as string | null,
    };
  }

  const item = findItemBySlugFrom(bundle, slug);
  const entity =
    (item
      ? bundle.entities.find(
          (candidate) => candidate.id === item.canonicalEntityId,
        )
      : undefined) ?? findEntityBySlugFrom(bundle, slug);
  const legacyGroup = entity
    ? workGroupForEntityFrom(bundle, entity.id)
    : undefined;
  const aliasedGroup = findWorkGroupBySlugFrom(bundle, slug);
  const resolvedGroup = legacyGroup ?? aliasedGroup ?? null;
  const entityAnchor =
    entity && resolvedGroup?.memberEntityIds.includes(entity.id)
      ? resolvedGroup.memberEntityIds.length > 1
        ? entity.id
        : null
      : entity
        ? entity.itemIds.find((id) => resolvedGroup?.itemIds.includes(id)) ??
          entity.itemIds[0] ??
          null
        : null;
  return {
    bundle,
    group: resolvedGroup,
    legacyAnchor: item?.id ?? entityAnchor,
    fallbackQuery:
      resolvedGroup === null
        ? item?.displayTitle ?? entity?.displayTitle ?? null
        : null,
  };
}

export async function generateMetadata({
  params,
}: WorkDetailProps): Promise<Metadata> {
  const { slug } = await params;
  const { group, fallbackQuery } = await resolveGroup(slug);
  if (!group) {
    return publicPageMetadata({
      title: fallbackQuery ?? "Work record",
      description: fallbackQuery
        ? `Find projects connected to ${fallbackQuery}.`
        : "This project is not available.",
      path: `/work/${encodeURIComponent(slug)}`,
      noindex: true,
    });
  }
  return publicPageMetadata({
    title: group.shortTitle || group.title,
    description: workMetadataDescription(group.title, group.summary),
    path: `/work/${encodeURIComponent(group.slug)}`,
    type: "article",
  });
}

export default async function WorkDetailPage({ params }: WorkDetailProps) {
  const nonce = await requestCspNonce();
  const { slug } = await params;
  const { bundle, group, legacyAnchor, fallbackQuery } =
    await resolveGroup(slug);
  if (!group && fallbackQuery) {
    permanentRedirect(
      `/work?q=${encodeURIComponent(fallbackQuery)}#work-index`,
    );
  }
  if (!group) notFound();
  if (legacyAnchor || slug !== group.slug) {
    permanentRedirect(
      `/work/${group.slug}${legacyAnchor ? `#${legacyAnchor}` : ""}`,
    );
  }

  const itemById = new Map(bundle.items.map((item) => [item.id, item]));
  const entityById = new Map(
    bundle.entities.map((entity) => [entity.id, entity]),
  );
  const items = group.itemIds
    .map((id) => itemById.get(id))
    .filter(
      (item): item is PortfolioItem =>
        Boolean(item && item.publicationState === "public"),
    )
    .sort(
      (left, right) =>
        (right.date.start ?? "").localeCompare(left.date.start ?? "") ||
        left.displayTitle.localeCompare(right.displayTitle),
    );
  if (!items.length) notFound();
  const primaryEntity = entityById.get(group.primaryEntityId);
  const primary =
    (primaryEntity?.primaryItemId
      ? itemById.get(primaryEntity.primaryItemId)
      : undefined) ?? items[0]!;
  const memberEntities = group.memberEntityIds
    .map((id) => entityById.get(id))
    .filter((entity) => entity !== undefined);
  const evidence = evidenceForItems(bundle, items);
  const presentation = workGroupCopyFor(group.id);
  const detailNote = presentation?.detailNote;
  const primaryArtifact =
    [primary, ...items].find((item) => publicArtifactUrl(item)) ?? primary;
  // The header already says when nothing is public, so the list need not repeat it.
  const hasPublicArtifact = Boolean(publicArtifactUrl(primaryArtifact));
  const ownerReviewed = primary.evidenceIds.includes("evidence:methodology:owner-reviewed-work");
  const directSubjects = new Set([
    group.id,
    ...group.memberEntityIds,
    ...group.itemIds,
  ]);
  const contextSubjects = new Set([
    ...group.programEntityIds,
    ...group.contextEntityIds,
    ...memberEntities.flatMap((entity) => entity.parentEntityIds),
  ]);
  const outcomes = publicMetricsFrom(bundle).filter(
    (metric) =>
      metric.displaySurfaces.includes("item_detail") &&
      directSubjects.has(metric.subjectId),
  );
  const context = publicMetricsFrom(bundle).filter(
    (metric) =>
      contextSubjects.has(metric.subjectId) &&
      metric.displaySurfaces.includes("collection"),
  );
  const organizations = partnerNamesFrom(
    group.organizationIds
      .map(
        (id) =>
          bundle.organizations.find((organization) => organization.id === id)
            ?.name,
      )
      .filter((name): name is string => Boolean(name)),
  );
  const bucket =
    workBuckets.find((candidate) => candidate.id === group.bucket)?.title ??
    humanizeWorkFilter(group.bucket);
  const bucketHref = `${workArchiveHref(
    parseWorkArchiveQuery({ bucket: group.bucket }),
  )}#work-index`;
  const archiveRecord = workArchiveRecordsFrom(bundle).find(
    (record) => record.id === group.id,
  );
  const topicFacets = archiveRecord
    ? workFacetsForRecord(archiveRecord).theme.slice(0, 3)
    : [];
  // A project with several sessions lists all of them. A project with one
  // session lists only its other forms, because the header already names it.
  const hasSeveralParts = memberEntities.length > 1 && items.length > 1;
  const listedItems = hasSeveralParts
    ? items
    : items.filter((item) => item.id !== primary.id);
  const entityAnchors = entityAnchorsFor(
    memberEntities,
    listedItems,
    primary.id,
  );
  const relatedProjects = relatedProjectLinks(bundle, group.slug);
  const itemsWithTheirOwnProject = new Set(
    publicWorkGroupsFrom(bundle).flatMap((candidate) => candidate.itemIds),
  );
  const relatedContextItems = [
    ...new Map(
      [...group.programEntityIds, ...group.contextEntityIds]
        .flatMap((entityId) => entityById.get(entityId)?.itemIds ?? [])
        .filter((itemId) => !itemsWithTheirOwnProject.has(itemId))
        .map((itemId) => itemById.get(itemId))
        .filter(
          (item): item is PortfolioItem =>
            Boolean(item && item.publicationState === "public"),
        )
        .map((item) => [item.id, item]),
    ).values(),
  ].sort(
    (left, right) =>
      (right.date.start ?? "").localeCompare(left.date.start ?? "") ||
      left.displayTitle.localeCompare(right.displayTitle),
  );
  const workUrl = absoluteSiteUrl(`/work/${encodeURIComponent(group.slug)}`);
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CreativeWork",
        "@id": `${workUrl}#work`,
        url: workUrl,
        name: group.title,
        headline: group.shortTitle,
        description: workMetadataDescription(group.title, group.summary),
        dateCreated: group.period.basis === "unknown" ? undefined : group.period.start ?? undefined,
        ...projectPersonRelationship(group.roleSummary),
        about: group.topics.map((topic) => humanizeWorkFilter(topic)),
        citation: evidence
          .map((source) => source.url)
          .filter((url): url is string => Boolean(url)),
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${workUrl}#breadcrumbs`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: absoluteSiteUrl("/"),
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Work",
            item: absoluteSiteUrl("/work"),
          },
          {
            "@type": "ListItem",
            position: 3,
            name: group.title,
            item: workUrl,
          },
        ],
      },
    ],
  };
  const hasPrimaryContent = Boolean(
    presentation?.workDone?.length || presentation?.impact?.length || presentation?.skills?.length ||
    topicFacets.length ||
      outcomes.length ||
      context.length,
  );

  return (
    <main id="main" className={`site-main ${styles.page}`} data-public-project>
      <SupportingDisclosureBehavior />
      <script
        nonce={nonce}
        suppressHydrationWarning
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(structuredData) }}
      />
      <header className={styles.hero} id={primary.id}>
        <div className={styles.heroTop}>
          <Link href="/work">← {SITE_COPY.work["detail-back"]}</Link>
          <div className={styles.kicker} aria-label="Work classification">
            <Link href={bucketHref} prefetch={false}>
              {bucket}
            </Link>
            <span>{workGroupPeriodLabel(group)}</span>
          </div>
        </div>
        {hasSeveralParts
          ? null
          : entityAnchors.get(primary.id)?.map((id) => <span id={id} key={id} />)}
        <h1>{group.title}</h1>
        <div className={styles.intro}>
          <p>{group.summary}</p>
          <PublicArtifactLink item={primaryArtifact} primary />
        </div>
      </header>

      <dl className={styles.facts} aria-label="Work facts">
        <Fact label={SITE_COPY.work["detail-role"]} value={group.roleSummary} />
        {ownerReviewed ? <Fact label={SITE_COPY.work["detail-status"]} value={primary.status} /> : null}
        <Fact
          label={SITE_COPY.work["detail-period"]}
          value={formatGroupPeriod(group)}
        />
        <Fact
          label={SITE_COPY.work["detail-organization"]}
          value={organizations.join(", ") || "Independent"}
        />
      </dl>

      {hasPrimaryContent || evidence.length ? (
        <div
          className={`${styles.content} ${
            hasPrimaryContent ? "" : styles.evidenceOnly
          }`}
        >
          {hasPrimaryContent ? <article className={styles.story}>
            {topicFacets.length ? (
              <div className={styles.topics} aria-label="Topics">
                {topicFacets.map((topic) => (
                  <Link
                    href={`${workArchiveHref(
                      parseWorkArchiveQuery({
                        bucket: group.bucket,
                        topic,
                      }),
                    )}#work-index`}
                    key={topic}
                    prefetch={false}
                  >
                    {workThemeFacetLabel(topic)}
                  </Link>
                ))}
              </div>
            ) : null}

            <WorkBullets title={SITE_COPY.work["detail-work-done"]} values={presentation?.workDone} />
            <WorkBullets title={SITE_COPY.work["detail-impact"]} values={presentation?.impact} />
            {presentation?.skills?.length ? (
              <section className={styles.contribution}>
                <h2>{SITE_COPY.work["detail-skills"]}</h2>
                <ul className={styles.skills}>
                  {presentation.skills.map((skill) => <li key={skill}>{skill}</li>)}
                </ul>
              </section>
            ) : null}

            {outcomes.length ? (
              <section
                className={styles.outcomes}
                aria-labelledby="outcomes-title"
              >
                <h2 id="outcomes-title">{SITE_COPY.work["detail-results"]}</h2>
                <MetricRows metrics={outcomes} />
              </section>
            ) : null}

            {context.length ? (
              <section
                className={styles.context}
                aria-labelledby="context-title"
              >
                <details className={styles.supportingDisclosure} data-supporting-disclosure>
                <summary><strong id="context-title">{SITE_COPY.work["detail-program-context"]}</strong></summary>
                <p className={styles.contextNote}>
                  {SITE_COPY.work["detail-context"]}
                </p>
                <MetricRows metrics={context} compact />
                </details>
              </section>
            ) : null}
          </article> : null}

          {evidence.length ? (
            <aside aria-labelledby="evidence-title" className={styles.evidence}>
              <details
                className={styles.supportingDisclosure}
                data-supporting-disclosure
              >
                <summary>
                  <strong aria-level={2} id="evidence-title" role="heading">
                    {SITE_COPY.work["detail-sources"]}
                  </strong>
                  <i aria-hidden="true">{evidence.length}</i>
                </summary>
                {detailNote ? <p>{detailNote}</p> : null}
                <ol>
                  {evidence.map((source) => (
                    <li key={source.id}>
                      {source.url && !isKnownUnavailablePublicUrl(source.url) ? (
                        <a href={source.url} rel="noreferrer" target="_blank">
                          <span>
                            {source.publisher ?? humanizeWorkFilter(source.kind)}
                          </span>
                          <strong>{source.title}</strong>
                          <i aria-hidden="true">↗</i>
                        </a>
                      ) : (
                        <span>
                          <small>
                            {source.publisher ?? humanizeWorkFilter(source.kind)}
                          </small>
                          <strong>{source.title}</strong>
                          {source.url ? <i>Historical host unavailable</i> : null}
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              </details>
            </aside>
          ) : null}
        </div>
      ) : null}

      {listedItems.length || relatedContextItems.length || relatedProjects.length ? (
        <div className={styles.more}>
          {listedItems.length ? (
            <section aria-labelledby="appearances-title">
              <details
                className={styles.supportingDisclosure}
                data-supporting-disclosure
              >
                <summary>
                  <strong aria-level={2} id="appearances-title" role="heading">
                    {hasSeveralParts && !hasPublicArtifact
                      ? SITE_COPY.work["detail-sessions"]
                      : SITE_COPY.work["detail-materials"]}
                  </strong>
                  <i aria-hidden="true">{listedItems.length}</i>
                </summary>
                <ol>
                  {listedItems.map((item) => {
                    const anchors = entityAnchors.get(item.id) ?? [];
                    const isPrimary = item.id === primary.id;
                    return (
                      <li id={isPrimary ? anchors[0] : item.id} key={item.id}>
                        {(isPrimary ? anchors.slice(1) : anchors).map((id) => (
                          <span id={id} key={id} />
                        ))}
                        <p className={styles.formMeta}>
                          {formatDate(item.date)} · {item.role}
                        </p>
                        <h3>{appearanceTitle(item, group)}</h3>
                        {hasPublicArtifact ? <PublicArtifactLink item={item} /> : null}
                      </li>
                    );
                  })}
                </ol>
              </details>
            </section>
          ) : null}

          {relatedContextItems.length || relatedProjects.length ? (
            <section aria-labelledby="related-context-title">
              <details
                className={styles.supportingDisclosure}
                data-supporting-disclosure
              >
                <summary>
                  <strong
                    aria-level={2}
                    id="related-context-title"
                    role="heading"
                  >
                    {SITE_COPY.work["detail-related"]}
                  </strong>
                  <i aria-hidden="true">
                    {relatedContextItems.length + relatedProjects.length}
                  </i>
                </summary>
                <ol>
                  {relatedProjects.map(({ href, title }) => (
                    <li key={href}>
                      <h3>
                        <Link href={href} prefetch={false}>{title}</Link>
                      </h3>
                    </li>
                  ))}
                  {relatedContextItems.map((item) => (
                    <li id={item.id} key={item.id}>
                      <p className={styles.formMeta}>
                        {formatDate(item.date)} · {humanizeWorkFilter(item.type)}
                      </p>
                      <h3>{item.displayTitle}</h3>
                      <PublicArtifactLink item={item} />
                    </li>
                  ))}
                </ol>
              </details>
            </section>
          ) : null}
        </div>
      ) : null}
    </main>
  );
}

function MetricRows({
  metrics,
  compact = false,
}: {
  metrics: ReturnType<typeof publicMetricsFrom>;
  compact?: boolean;
}) {
  const { current, historical } = splitMetricHistory(metrics);
  return (
    <div className={compact ? styles.contextList : styles.outcomeList}>
      {current.map((metric) => (
        <article key={metric.id}>
          <strong>{metric.displayValue}</strong>
          <div>
            <h3>{metric.label}</h3>
            <span>{metric.period.label}</span>
            <Link href={`/sources#${metric.id}`} prefetch={false}>{SITE_COPY.work["detail-metric-source"]}</Link>
          </div>
        </article>
      ))}
      {historical.length ? (
        <details className={styles.supportingDisclosure} data-supporting-disclosure>
          <summary>{SITE_COPY.work["detail-history"]}</summary>
          {historical.map((metric) => (
            <article key={metric.id} id={metric.id}>
              <strong>{metric.displayValue}</strong>
              <div><h3>{metric.label}</h3><span>{metric.period.label}</span>
                <Link href={`/sources#${metric.id}`} prefetch={false}>{SITE_COPY.work["detail-metric-source"]}</Link>
              </div>
            </article>
          ))}
        </details>
      ) : null}
    </div>
  );
}

function WorkBullets({ title, values }: { title: string; values?: readonly string[] }) {
  if (!values?.length) return null;
  return <section className={styles.contribution}>
    <h2>{title}</h2>
    <ul>{values.map((value) => <li key={value}>{value}</li>)}</ul>
  </section>;
}

function appearanceTitle(item: PortfolioItem, group: WorkGroup) {
  return item.displayTitle === group.title
    ? humanizeWorkFilter(item.type)
    : item.displayTitle;
}

/**
 * Older links point at a session's entity ID. Each one lands on that session's
 * entry, or on the page header when the session has no entry of its own.
 */
function entityAnchorsFor(
  entities: readonly CanonicalEntity[],
  listedItems: readonly PortfolioItem[],
  headerId: string,
) {
  const anchors = new Map<string, string[]>();
  if (entities.length < 2) return anchors;
  for (const entity of entities) {
    const targetId =
      listedItems.find(({ id }) => entity.itemIds.includes(id))?.id ?? headerId;
    anchors.set(targetId, [...(anchors.get(targetId) ?? []), entity.id]);
  }
  return anchors;
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function evidenceForItems(
  bundle: AnishContentBundle,
  items: PortfolioItem[],
): EvidenceSource[] {
  const ids = new Set(items.flatMap((item) => item.evidenceIds));
  return bundle.evidence.filter(
    (source) => ids.has(source.id) && source.access === "public_web",
  );
}

function formatGroupPeriod(group: WorkGroup) {
  if (
    group.yearStart &&
    group.yearEnd &&
    group.yearStart !== group.yearEnd
  ) {
    return `${group.yearStart}—${group.yearEnd}`;
  }
  const { start, end, precision } = group.period;
  if (start && end && precision === "day") {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }).formatRange(new Date(start), new Date(end));
  }
  return formatDate(group.period);
}

function formatDate(date: ContentDate) {
  if (!date.start) return "Date unlisted";
  if (date.precision === "year") return date.start.slice(0, 4);
  const normalized =
    date.precision === "month" ? `${date.start.slice(0, 7)}-01` : date.start;
  return new Intl.DateTimeFormat("en-US", {
    month: date.precision === "month" ? "long" : "short",
    day: date.precision === "month" ? undefined : "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${normalized}T00:00:00Z`));
}

function publicArtifactUrl(item: PortfolioItem) {
  return item.urls.find(({ url }) => !isKnownUnavailablePublicUrl(url));
}

function PublicArtifactLink({
  item,
  primary = false,
}: {
  item: PortfolioItem;
  primary?: boolean;
}) {
  const url = publicArtifactUrl(item);
  if (!url) {
    return (
      <span className={styles.historicalLink}>
        {item.evidenceIds.includes("evidence:methodology:owner-reviewed-work")
          ? SITE_COPY.work["detail-materials-private"]
          : "Historical source unavailable"}
      </span>
    );
  }
  return (
    <a
      className={primary ? styles.primaryArtifact : styles.artifactLink}
      href={url.url}
      data-measure-artifact
      rel="noreferrer"
      target="_blank"
    >
      {artifactLinkLabel(item.type, url.url)}{" "}
      <span aria-hidden="true">↗</span>
    </a>
  );
}

function artifactLinkLabel(type: PortfolioItem["type"], url: string) {
  const labels: Record<PortfolioItem["type"], string> = {
    event: "View event",
    article: "Read article",
    course: "Open course",
    recording: "Watch recording",
    technical_report: "Read report",
    external_reference: "Open reference",
    producer_credit: "View credit",
    translation: "Read translation",
    mirror: "Open mirror",
    profile: "View profile",
    open_source_repo: "View repository",
    open_source_pr: "View pull request",
  };
  // Some workshop records link directly to their public materials.
  if (type === "course" || type === "event" || type === "technical_report") {
    if (url.startsWith("https://github.com/")) return labels.open_source_repo;
    if (/^https:\/\/(?:www\.youtube\.com|youtu\.be)\//.test(url)) return labels.recording;
  }
  return labels[type];
}
