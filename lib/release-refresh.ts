/**
 * Each release serves only its own hashed files. A page saved or opened before
 * the release can still name older ones, which leaves it unstyled or inert.
 * These two scripts replace such a page with the current one.
 *
 * A page that was itself reloaded moments ago stays as the server rendered it,
 * so a file that stays missing cannot loop. Studio is left alone: a reload
 * could discard something the owner is typing.
 */
const IN_STUDIO = `/^\\/studio(?:\\/|$)/.test(location.pathname)`;
const RELOAD_ONCE = `window.replacedByRelease ||=
  (performance.getEntriesByType("navigation")[0]?.type !== "reload" || performance.now() > 30_000) &&
  (location.reload(), true);`;

/**
 * The Worker's answer when a page asks for a script that a release removed. It
 * never finishes, because an error would make the framework replace a readable
 * page with its error screen.
 */
export const REMOVED_SCRIPT = `if (${IN_STUDIO}) {
  throw new Error("This script belongs to an earlier release.");
}
${RELOAD_ONCE}
await new Promise(() => {});
`;

/**
 * Runs in the head, once the page's stylesheets have loaded or failed. Browsers
 * attach a sheet to a failed link as well: it has no rules, or refuses to list
 * them. Its error event has already fired by then, so listening is too late.
 */
export const STYLESHEET_CHECK = `{
  const failed = ({ sheet }) => {
    try { return !sheet.cssRules.length; } catch { return true; }
  };
  const styles = document.querySelectorAll('link[rel="stylesheet"][href^="/_next/static/"]');
  if (!${IN_STUDIO} && [...styles].some(failed)) {
    ${RELOAD_ONCE}
  }
}`;
