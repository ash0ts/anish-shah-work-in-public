import type { Metadata } from "next";
import { Suspense } from "react";
import { PublicMeasurement } from "@/components/measurement/PublicMeasurement";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { PreviewEnvironmentNotice } from "@/components/PreviewEnvironmentNotice";
import { ExperienceAudioProvider } from "@/components/experience-audio/ExperienceAudioProvider";
import { runtimeRootMetadata } from "@/lib/server/root-metadata";
import { runtimeSiteMeasurementConfigured } from "@/lib/server/runtime-env";
import { SITE_COPY } from "@/lib/copy";
import siteStyles from "./globals.css?inline";

export async function generateMetadata(): Promise<Metadata> {
  return runtimeRootMetadata();
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <style id="site-foundation">{siteStyles}</style>
        <link rel="icon" href="/favicon.png" />
        <link
          rel="preload"
          href="/fonts/recursive-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        <ExperienceAudioProvider>
          <PreviewEnvironmentNotice />
          <a className="skip-link" href="#main">
            {SITE_COPY.site["skip-link"]}
          </a>
          <SiteHeader />
          <div className="site-frame">
            {children}
            <SiteFooter />
            {runtimeSiteMeasurementConfigured() ? <Suspense fallback={null}><PublicMeasurement /></Suspense> : null}
          </div>
        </ExperienceAudioProvider>
      </body>
    </html>
  );
}
