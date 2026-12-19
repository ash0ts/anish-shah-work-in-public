import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { studyCopy } from "@/lib/play-project-copy";
import { RooftopStudy } from "@/components/play/rooftops/RooftopStudy";
import { ProjectLinks } from "@/components/play/room-platform/SideProjects";
import styles from "@/components/play/room-platform/RoomOverview.module.css";
import { SITE_COPY } from "@/lib/copy";
import { resolveStudy, studyHref } from "@/lib/play-side-projects";
import { hasPublicQuery, publicPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ study: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const [{ study }, query] = await Promise.all([params, searchParams]);
  const selected = resolveStudy(study);
  if (!selected) notFound();
  const { title, description, tool } = studyCopy(selected.current);
  return publicPageMetadata({
    title: `${title} · ${tool}`,
    description,
    path: studyHref(selected.current),
    noindex: hasPublicQuery(query),
  });
}

export default async function ProjectStudyPage({ params, searchParams }: PageProps) {
  const selected = resolveStudy((await params).study);
  if (!selected) notFound();
  // Keep the complete memorial out of the room and other studies.
  const Directory = selected.current === "psp-listings"
    ? (await import("./ArchiveDirectory")).ArchiveDirectory : null;

  return (
    <main className={`site-main ${styles.page}`} id="main">
      <RooftopStudy {...selected} standalone>
        {Directory && <Directory query={await searchParams} />}
      </RooftopStudy>
      <section className={styles.projects}>
        <h2>{SITE_COPY.play["side-projects-title"]}</h2>
        <ProjectLinks className={styles.projectLinks} />
      </section>
    </main>
  );
}
