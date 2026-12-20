import { SITE_COPY } from "@/lib/copy";
import { projectGroups, studyCopy } from "@/lib/play-project-copy";
import { FREQUENCIES, projectForStudy, studyHref } from "@/lib/play-side-projects";

const copy = SITE_COPY.play;
export const frequencies = FREQUENCIES.map(({ id, signs }) => ({
  id,
  signs: signs.map(project => ({
    ...project,
    key: project.study === "orbit" || project.study === "namecode" ? project.study : project.id,
    name: project.study === "at-the-station" ? copy["projects-station-sign"] :
      project.study === "namecode" || project.study === "hero-hold"
      ? studyCopy(project.study).control : copy[`side-project-${project.id}-name`],
    summary: project.study === "namecode" ? copy["projects-namecode-intro"] :
      project.study === "orbit" ? copy["projects-orbit-hint"] :
      project.study === "hero-hold" ? copy["projects-hold-hint"] : copy[`side-project-${project.id}-summary`],
  })),
}));

export function ProjectLinks({ className }: { className: string }) {
  return (
    <nav className={className} data-room-project-links aria-label={copy["side-projects-title"]}>
      {projectGroups.map(group => (
        <div key={group.id} role="group" aria-label={group.name}>
          <strong>{group.name}</strong>
          {group.studies.map(study => {
            const { id, studies, light } = projectForStudy(study)!;
            const name = id === "flowblock" ? (study === "orbit" ? copy["projects-flow"] : copy["projects-hold"]) :
              study === studies[0] ? copy[`side-project-${id}-name`] : studyCopy(study).control;
            return <a key={study} href={studyHref(study)} title={studyCopy(study).title}>
              <span style={{ color: light }} aria-hidden="true">✦</span>{name}
            </a>;
          })}
        </div>
      ))}
    </nav>
  );
}
