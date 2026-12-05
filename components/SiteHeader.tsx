import { SITE_COPY } from "@/lib/copy";
import { PrimaryNavigation } from "./PrimaryNavigation";

const navigation = [
  [SITE_COPY.site["header-about"], "/about"],
  [SITE_COPY.site["header-work"], "/work"],
  [SITE_COPY.site["header-play"], "/play"],
] as const;

export function SiteHeader() {
  const wordmark = SITE_COPY.site["header-wordmark"];
  return (
    <header className="site-header">
      <PrimaryNavigation homeLabel={wordmark} items={navigation} />
    </header>
  );
}
