import { redirect } from "next/navigation";
import { SITE_COPY } from "@/lib/copy";
import { studyHref } from "@/lib/play-side-projects";
import { archivePage, isArchiveFilename, regions, SEARCH_LIMIT } from "@/lib/server/play-archive";
import archive from "@/components/play/rooftops/Archive.module.css";

const copy = SITE_COPY.play;
const path = studyHref("psp-listings");
const format = new Intl.NumberFormat("en-US");

export function ArchiveDirectory({ query }: { query: Parameters<typeof archivePage>[0] }) {
  // Drop pasted filenames from the URL and the framework's serialized search parameters.
  if (isArchiveFilename(query.q)) redirect(path + "#psp-directory");
  const { search, tag, sort, current, pages, total, distinct, sizeMiB, records, selected, editions } = archivePage(query);
  function pageHref(page: number) {
    const parameters = new URLSearchParams();
    if (search) parameters.set("q", search);
    if (tag) parameters.set("region", tag);
    if (sort) parameters.set("order", sort);
    if (page !== 1) parameters.set("page", String(page));
    return path + (parameters.size ? `?${parameters}` : "") + "#psp-directory";
  }

  return (
    <section className={archive.directory} id="psp-directory" aria-labelledby="psp-heading">
      <h2 id="psp-heading">{copy["projects-psp-index"]}</h2>
      <p>{copy["projects-psp-result"]}</p>
      <form action={`${path}#psp-directory`} method="get" className={archive.filter} role="search">
        <label htmlFor="listing-search">
          {copy["projects-psp-search"]}
          <input id="listing-search" name="q" type="search" maxLength={SEARCH_LIMIT} defaultValue={search} />
        </label>
        <label htmlFor="listing-region">
          {copy["projects-psp-region"]}
          <select id="listing-region" name="region" defaultValue={tag}>
            <option value="">{copy["projects-psp-anywhere"]}</option>
            {regions.map(region => <option key={region} value={region}>{region}</option>)}
          </select>
        </label>
        <label htmlFor="listing-order">
          {copy["projects-psp-order"]}
          <select id="listing-order" name="order" defaultValue={sort}>
            <option value="">{copy["projects-psp-capture"]}</option>
            <option value="date">{copy["projects-psp-recent"]}</option>
            <option value="size">{copy["projects-psp-largest"]}</option>
          </select>
        </label>
        <button type="submit">{copy["projects-psp-find"]}</button>
      </form>
      <div className={archive.totals}>
        <p>
          {format.format(total)} {copy[total === 1 ? "projects-psp-one" : "projects-psp-count"]} ·{" "}
          {format.format(distinct)} {copy[distinct === 1 ? "projects-psp-single" : "projects-psp-unique"]}
          {total > 0 && <> · {copy["projects-psp-combined-label"]} {sizeMiB >= 1024 ** 2
            ? (sizeMiB / 1024 ** 2).toFixed(2) + " TiB" : sizeMiB >= 1024
              ? (sizeMiB / 1024).toFixed(2) + " GiB" : sizeMiB.toFixed(1) + " MiB"}</>}
        </p>
        {(search || tag || sort) && <a href={`${path}#psp-directory`}>{copy["projects-psp-clear"]}</a>}
      </div>
      {records.length ? (
        <>
          <table className={archive.records} aria-label={copy["projects-psp-index"]}>
            <thead><tr>
              <th scope="col">{copy["projects-psp-name"]}</th>
              <th scope="col">{copy["projects-psp-region"]}</th>
              <th scope="col">{copy["projects-psp-listed"]}</th>
              <th scope="col">{copy["projects-psp-size"]}</th>
            </tr></thead>
            <tbody>
              {records.map((row, index) => (
                <tr key={editions[index]} id={selected === editions[index] ? "edition-" + selected : undefined}>
                  <th scope="row">{row.title}{row.disc && <small> · {copy["projects-psp-disc"]} {row.disc}</small>}</th>
                  <td>{row.region.join(", ")}</td>
                  <td>{row.listedAt.slice(0, 11).replaceAll("-", " ")}</td>
                  <td>{row.displayedSize}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {pages > 1 && (
            <nav className={archive.pages} aria-label={copy["projects-psp-index"]}>
              {current > 1 && <a href={pageHref(current - 1)} rel="prev">{copy["projects-psp-prev"]}</a>}
              <form method="get" action={`${path}#psp-directory`} className={archive.jump}>
                {search && <input type="hidden" name="q" value={search} />}
                {tag && <input type="hidden" name="region" value={tag} />}
                {sort && <input type="hidden" name="order" value={sort} />}
                <label>
                  {copy["projects-psp-page"]}
                  <input name="page" type="number" inputMode="numeric" min={1} max={pages}
                    defaultValue={current} required />
                  / {pages}
                </label>
                <button type="submit">{copy["projects-psp-go"]}</button>
              </form>
              {current < pages && <a href={pageHref(current + 1)} rel="next">{copy["projects-psp-next"]}</a>}
            </nav>
          )}
        </>
      ) : <p>{copy["projects-psp-empty"]}</p>}
    </section>
  );
}
