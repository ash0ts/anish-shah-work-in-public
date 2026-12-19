"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import styles from "./card.module.css";

type Labels = Record<"save" | "share" | "copy" | "copied" | "manual" | "failed", string>;

// These capabilities are fixed for the document. Keep the server and the
// first client render identical, including in browsers without either API.
const subscribe = () => () => {};
const unavailable = () => false;
const canCopy = () => typeof navigator.clipboard?.writeText === "function";
const canShare = () => typeof navigator.share === "function";

export function CardActions({ url, name, labels }: { url: string; name: string; labels: Labels }) {
  const copyAvailable = useSyncExternalStore(subscribe, canCopy, unavailable);
  const shareAvailable = useSyncExternalStore(subscribe, canShare, unavailable);
  const [notice, setNotice] = useState("");
  const copied = notice === labels.copied;

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setNotice(""), 2400);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setNotice(labels.copied);
    } catch {
      setNotice(labels.manual);
    }
  }

  async function share() {
    setNotice("");
    try {
      await navigator.share({ title: name, url });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setNotice(labels.failed);
    }
  }

  return (
    <div className={styles.controls}>
      <div className={styles.actions}>
        <a href="/card/anish-shah.vcf" download="anish-shah.vcf">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="9" cy="7" r="3.5" />
            <path d="M2.5 20v-1a6.5 6.5 0 0 1 13 0v1M19 7v6m-3-3h6" />
          </svg>
          {labels.save}
        </a>
        {copyAvailable && <button type="button" onClick={copyLink}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {copied ? <path d="m4 13 5 5L20 6" /> : <path d="m9 15 6-6m-4-2 2-2a4.25 4.25 0 1 1 6 6l-2 2m-4 4-2 2a4.25 4.25 0 1 1-6-6l2-2" />}
          </svg>
          {copied ? labels.copied : labels.copy}
        </button>}
        {shareAvailable && <button type="button" onClick={share}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 15V2m-5 5 5-5 5 5M6 10H4v11h16V10h-2" />
          </svg>
          {labels.share}
        </button>}
      </div>
      <p role="status" className={copied ? styles.spoken : undefined}>{notice}</p>
    </div>
  );
}
