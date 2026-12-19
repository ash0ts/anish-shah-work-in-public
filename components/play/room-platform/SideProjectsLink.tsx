import { SITE_COPY } from "@/lib/copy";

export function SideProjectsLink({ className }: { className: string }) {
  // Leave the shared Play layout entirely. A client transition would retain
  // the active modal, WebGL scene and room shortcuts on this non-object page.
  return (
    // eslint-disable-next-line @next/next/no-html-link-for-pages
    <a className={className} href="/play/projects">
      {SITE_COPY.play["projects-title"]} <span aria-hidden="true">↗</span>
    </a>
  );
}
