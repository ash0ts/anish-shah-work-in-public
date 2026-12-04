// Missing, malformed, or unavailable settings fail closed. No migration.
const key = "site_measurement_v1";

export async function siteMeasurementEnabled(db: D1Database | null | undefined): Promise<boolean> {
  if (!db) return false;
  try {
    const row = await db.prepare(
      "SELECT value_json FROM editorial_settings WHERE key = ? LIMIT 1",
    ).bind(key).first<{ value_json: string }>();
    return row?.value_json === '{"enabled":true}';
  } catch {
    return false;
  }
}

export async function setSiteMeasurementEnabled(
  db: D1Database, enabled: boolean, owner: string,
): Promise<void> {
  await db.prepare(
    `INSERT INTO editorial_settings (key, value_json, updated_by_email, updated_at)
     VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET
       value_json = excluded.value_json,
       updated_by_email = excluded.updated_by_email,
       updated_at = excluded.updated_at`,
  ).bind(key, JSON.stringify({ enabled }), owner, new Date().toISOString()).run();
}
