import type { Metadata } from "next";
import { HomeIntroduction } from "@/components/HomeIntroduction";
import { ImpactEvidence } from "@/components/ImpactEvidence";
import { homepageImpactTracksFrom } from "@/lib/home-impact";
import { homeWorkAreasFrom } from "@/lib/home-presentation";
import { getPublicContentView } from "@/lib/server/public-content";
import { requestCspNonce } from "@/lib/server/csp";
import {
  absoluteSiteUrl,
  buildHomeStructuredData,
  publicPageMetadata,
  safeJsonLd,
} from "@/lib/seo";
import { SITE_COPY } from "@/lib/copy";
import styles from "./home.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = publicPageMetadata({
  title: SITE_COPY.home["seo-title"],
  description: SITE_COPY.home["seo-description"],
  path: "/",
  type: "profile",
});

export default async function Home() {
  const nonce = await requestCspNonce();
  const { bundle } = await getPublicContentView();
  const areas = homeWorkAreasFrom(bundle);
  const impactTracks = homepageImpactTracksFrom(bundle);
  const profileUrl = absoluteSiteUrl("/");
  const structuredData = buildHomeStructuredData(bundle, profileUrl);

  return (
    <main id="main" className={`site-main ${styles.home}`}>
      {/* Home is text-led. Preload its body and metric-label fonts here
          instead of competing with the Play poster on every route. */}
      <link rel="preload" href="/fonts/hanken-grotesk-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      <link rel="preload" href="/fonts/ibm-plex-mono-medium-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      <script
        nonce={nonce}
        suppressHydrationWarning
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(structuredData) }}
      />
      <HomeIntroduction
        headline={bundle.profile.headline}
        summary={bundle.profile.summary}
        areas={areas}
      />
      <ImpactEvidence tracks={impactTracks} />
    </main>
  );
}
