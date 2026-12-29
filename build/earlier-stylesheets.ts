import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

const FOLDER = fileURLToPath(new URL("./earlier-stylesheets/", import.meta.url));

/**
 * Publishes the stylesheets that v2.11.0 removed, at their old addresses.
 * Before v2.11.1, Safari could show a saved page for a day after a release,
 * and pages saved from v2.10.1 have no way to replace themselves. The last of
 * them expire at 05:10 UTC on 30 December 2026: delete this plugin and its
 * folder in the first release after that.
 */
export function earlierStylesheets(): Plugin {
  return {
    name: "site:earlier-stylesheets",
    apply: "build",
    async generateBundle() {
      if (this.environment.name !== "client") return;
      for (const name of await readdir(FOLDER)) {
        this.emitFile({
          type: "asset",
          fileName: `_next/static/css/${name}`,
          source: await readFile(`${FOLDER}${name}`),
        });
      }
    },
  };
}
