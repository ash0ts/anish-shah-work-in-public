import type { Metadata } from "next";
import { SITE_COPY } from "@/lib/copy";
import { publicPageMetadata } from "@/lib/seo";
import { PUBLIC_SITE_ORIGIN } from "@/lib/site-constants";
import { CardActions } from "./CardActions";
import styles from "./card.module.css";

const copy = SITE_COPY.site;
const portfolio = new URL("/", PUBLIC_SITE_ORIGIN);

export const metadata: Metadata = publicPageMetadata({
  path: "/card",
  title: copy["card-title"],
  description: copy["card-description"],
  noindex: true,
});

export default function CardPage() {
  return (
    <main id="main" className={`site-main ${styles.stage}`}>
      <div className={styles.wallet}>
        <div className={styles.card}>
          <div className={styles.city}>
            <h1>{copy["header-wordmark"]}</h1>
            <p>{copy["card-identity"]}</p>
            <span aria-hidden="true" className={styles.star} />
          </div>
          <div className={styles.code}>
            <p>{copy["card-scan"]}</p>
            {/* The quiet zone is part of the verified SVG. Never overlay or crop it. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/card/portfolio.svg" width="296" height="296" alt={copy["card-alt"]} />
            <a href={portfolio.href}>{portfolio.host}<span aria-hidden="true">↗</span></a>
          </div>
        </div>
        <CardActions url={portfolio.href} name={copy["header-wordmark"]} labels={{
          save: copy["card-save"], share: copy["card-share"], copy: copy["card-copy"],
          copied: copy["card-copied"], manual: copy["card-manual"], failed: copy["card-share-error"],
        }} />
      </div>
    </main>
  );
}
