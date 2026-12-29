import type { Metadata } from "next";
import { Suspense } from "react";
import { PublicMeasurement } from "@/components/measurement/PublicMeasurement";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { PreviewEnvironmentNotice } from "@/components/PreviewEnvironmentNotice";
import { ExperienceAudioProvider } from "@/components/experience-audio/ExperienceAudioProvider";
import { StylesheetCheck } from "@/components/StylesheetCheck";
import { runtimeRootMetadata } from "@/lib/server/root-metadata";
import { runtimeSiteMeasurementConfigured } from "@/lib/server/runtime-env";
import { SITE_COPY } from "@/lib/copy";
import "./globals.css";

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
        <link rel="icon" href="/favicon.png" />
        <link
          rel="preload"
          href="/fonts/recursive-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/hanken-grotesk-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/ibm-plex-mono-medium-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <StylesheetCheck />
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
