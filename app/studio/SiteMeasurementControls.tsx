"use client";

import { useState } from "react";
import styles from "./studio.module.css";

export function SiteMeasurementControls({ initiallyEnabled }: { initiallyEnabled: boolean }) {
  const [enabled, setEnabled] = useState(initiallyEnabled);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function toggle() {
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/studio/site-measurement", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: !enabled }),
      });
      if (!response.ok) throw new Error("Save failed");
      const result: { enabled: boolean } = await response.json();
      setEnabled(result.enabled);
      setMessage(result.enabled ? "Accepting opted-in measurements." : "Measurements paused.");
    } catch {
      setMessage("Could not save. Reload Studio to check the current setting.");
    } finally {
      setPending(false);
    }
  }
  return (
    <section className={styles.notice} aria-labelledby="site-measurement-heading">
      <h2 id="site-measurement-heading">Site measurement</h2>
      <p>{enabled ? "Accepting opted-in measurements." : "Paused. New events are not stored."}</p>
      <button type="button" disabled={pending} onClick={() => void toggle()}>
        {enabled ? "Pause measurement" : "Accept opted-in measurements"}
      </button>
      <p role="status">{message}</p>
    </section>
  );
}
