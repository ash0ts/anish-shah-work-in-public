import type { WorkArchiveRecord } from "@/lib/work-index";
import { workFacetsForRecord } from "@/lib/work-facets";
import { workOrganizationLabelForId } from "@/lib/work-organizations";
import { validWorkPage, WORK_QUERY_KEYS } from "./work-query-policy";

export type WorkSearchParams = Record<
  string,
  string | string[] | undefined
>;

export type WorkArchiveQuery = {
  query: string;
  bucket: string;
  topic: string;
  year: string;
  format: string;
  organization: string;
  role: string;
  practice: string;
  organizations: string;
  page: number;
};

export const WORK_ARCHIVE_PAGE_SIZE = 24;

export type WorkArchivePage<T> = {
  currentPage: number;
  items: T[];
  pageSize: number;
  rangeEnd: number;
  rangeStart: number;
  totalItems: number;
  totalPages: number;
};

export type WorkArchiveHeadingContext = {
  bucketTitle: string | null;
  defaultHeading: string;
  filteredHeading: string;
  organizationName: string | null;
  query: WorkArchiveQuery;
  topicLabel: string | null;
};

type WorkArchiveQueryPatch = Partial<
  Record<
    | "q"
    | "bucket"
    | "topic"
    | "year"
    | "format"
    | "organization"
    | "role"
    | "practice"
    | "organizations"
    | "page",
    string | number | null
  >
>;

const queryParameterOrder = WORK_QUERY_KEYS;

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function normalized(value: string): string {
  return value.normalize("NFKC").trim().toLocaleLowerCase();
}

export function parseWorkArchiveQuery(
  params: WorkSearchParams,
): WorkArchiveQuery {
  const pageValue = first(params.page);
  const parsedPage = validWorkPage(pageValue) ? Number(pageValue) : 1;
  return {
    query: first(params.q).trim(),
    bucket: first(params.bucket),
    topic: first(params.topic),
    year: first(params.year),
    format: first(params.format),
    organization: first(params.organization),
    role: first(params.role),
    // Retained only so old bookmarked practice URLs keep working.
    practice: first(params.practice),
    organizations: first(params.organizations) === "all" ? "all" : "",
    page: Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1,
  };
}

function queryEntries(query: WorkArchiveQuery) {
  return {
    q: query.query,
    bucket: query.bucket,
    topic: query.topic,
    year: query.year,
    format: query.format,
    organization: query.organization,
    role: query.role,
    practice: query.practice,
    organizations: query.organizations,
    page: query.page === 1 ? "" : String(query.page),
  };
}

export function workArchiveHref(
  query: WorkArchiveQuery,
  patch: WorkArchiveQueryPatch = {},
): string {
  const values: Record<(typeof queryParameterOrder)[number], string> = {
    ...queryEntries(query),
  };
  for (const [key, value] of Object.entries(patch)) {
    if (!(queryParameterOrder as readonly string[]).includes(key)) continue;
    values[key as keyof typeof values] =
      value === null || value === "" ? "" : String(value);
  }

  const parameters = new URLSearchParams();
  for (const key of queryParameterOrder) {
    if (values[key]) parameters.set(key, values[key]);
  }
  const suffix = parameters.toString();
  return suffix ? `/work?${suffix}` : "/work";
}

export function workResultHeading({
  bucketTitle,
  defaultHeading,
  filteredHeading,
  organizationName,
  query,
  topicLabel,
}: WorkArchiveHeadingContext): string {
  if (query.query) return `Results for “${query.query}”`;
  if (organizationName) return `${organizationName} projects`;
  if (bucketTitle && topicLabel) return `${topicLabel} · ${bucketTitle}`;
  if (topicLabel) return `${topicLabel} projects`;
  if (bucketTitle) return bucketTitle;
  if (query.year) return `Projects from ${query.year}`;
  const hasFilter = Boolean(
    query.bucket ||
      query.topic ||
      query.format ||
      query.organization ||
      query.role ||
      query.practice,
  );
  return hasFilter ? filteredHeading : defaultHeading;
}

export function legacyMapRedirectPath(
  params: WorkSearchParams,
): string | null {
  if (first(params.view) !== "map") return null;
  return workArchiveHref(parseWorkArchiveQuery(params));
}

function parentSearchText(work: WorkArchiveRecord): string {
  return normalized(
    [
      work.title,
      work.summary ?? "",
      work.role,
      work.kind,
      ...work.formats,
      ...work.topics,
      ...work.organizationNames,
      ...work.searchAliases,
    ].join(" "),
  );
}

function coreParentSearchText(work: WorkArchiveRecord): string {
  return normalized(
    [
      work.title,
      work.summary ?? "",
      work.role,
      work.kind,
      ...work.formats,
      ...work.topics,
      ...work.organizationNames,
    ].join(" "),
  );
}

function childSearchText(child: WorkArchiveRecord["childItems"][number]) {
  return normalized(
    [
      child.title,
      child.displayTitle,
      child.shortTitle,
      child.slug,
      child.role,
      child.type,
      ...child.aliases,
    ].join(" "),
  );
}

export function matchingChildForQuery(
  work: WorkArchiveRecord,
  rawQuery: string,
): WorkArchiveRecord["childItems"][number] | undefined {
  const needle = normalized(rawQuery);
  if (!needle) return undefined;
  const exactChild = work.childItems.find((child) =>
    [child.slug, ...child.aliases].some(
      (alias) => normalized(alias) === needle,
    ),
  );
  if (exactChild) return exactChild;
  const exactTitleChild = work.childItems.find((child) =>
    [child.title, child.displayTitle, child.shortTitle].some(
      (title) => normalized(title) === needle,
    ),
  );
  if (exactTitleChild) return exactTitleChild;
  if (coreParentSearchText(work).includes(needle)) return undefined;
  return work.childItems.find((child) =>
    childSearchText(child).includes(needle),
  );
}

export function filterWorkArchiveRecords(
  records: WorkArchiveRecord[],
  query: WorkArchiveQuery,
): WorkArchiveRecord[] {
  const needle = normalized(query.query);
  // A directory link must match its exact project count, even when a legacy
  // ecosystem uses the same ID (for example, MLOps Community vs MLOps World).
  const curatedOrganization = workOrganizationLabelForId(query.organization);
  return records.filter((work) => {
    const facets = workFacetsForRecord(work);
    const searchMatches =
      !needle ||
      parentSearchText(work).includes(needle) ||
      work.childItems.some((child) => childSearchText(child).includes(needle));
    return (
      searchMatches &&
      (!query.bucket || work.bucket === query.bucket) &&
      (!query.topic ||
        work.topics.includes(query.topic) ||
        facets.theme.includes(
          query.topic as (typeof facets.theme)[number],
        )) &&
      (!query.year ||
        (query.year === "undated"
          ? work.yearStart === null && work.yearEnd === null
          : Number(query.year) >= (work.yearStart ?? Number.MAX_SAFE_INTEGER) &&
            Number(query.year) <= (work.yearEnd ?? Number.MIN_SAFE_INTEGER))) &&
      (!query.format ||
        work.formats.includes(query.format) ||
        facets.media.includes(
          query.format as (typeof facets.media)[number],
        )) &&
      (!query.organization ||
        work.organizationMarkIds.includes(query.organization) ||
        work.organizationIds.includes(query.organization) ||
        (!curatedOrganization &&
          facets.ecosystem.includes(
            query.organization as (typeof facets.ecosystem)[number],
          ))) &&
      (!query.role ||
        work.role === query.role ||
        facets.contribution === query.role) &&
      (!query.practice || work.practice === query.practice)
    );
  });
}

export function paginateWorkArchiveRecords<T>(
  records: T[],
  requestedPage: number,
  pageSize = WORK_ARCHIVE_PAGE_SIZE,
): WorkArchivePage<T> {
  const safePageSize = Math.max(1, Math.trunc(pageSize));
  const totalItems = records.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const normalizedPage = Number.isFinite(requestedPage)
    ? Math.max(1, Math.trunc(requestedPage))
    : 1;
  const currentPage = normalizedPage;
  const startIndex = (currentPage - 1) * safePageSize;
  const items = records.slice(startIndex, startIndex + safePageSize);

  return {
    currentPage,
    items,
    pageSize: safePageSize,
    rangeEnd: items.length ? startIndex + items.length : 0,
    rangeStart: items.length ? startIndex + 1 : 0,
    totalItems,
    totalPages,
  };
}

export function humanizeWorkFilter(value: string): string {
  return value
    .replaceAll("_", " ")
    .replaceAll("-", " ")
    .replace(/\b\p{L}/gu, (character) => character.toLocaleUpperCase());
}

export function workOrganizationFilterLabel(value: string): string {
  return workOrganizationLabelForId(value) ?? humanizeWorkFilter(value);
}
