import {
  mayNamePrivateBooks,
  parseStoredConnectorPublicPayload,
} from "./public-payload-policy";
import type { UndoRefreshResult } from "./repository-contracts";
import { databaseOrNull } from "./repository-primitives";
import { RUN_LOCK_WINDOW_MS } from "./repository-refresh";
import type { ConnectorProvider } from "./types";

/**
 * Removes the newest snapshot so the retained one before it is live again.
 * Nothing is requested from the provider.
 */
export async function undoConnectorRefresh(
  provider: ConnectorProvider,
  actorEmail: string,
): Promise<UndoRefreshResult> {
  const database = databaseOrNull();
  if (!database) {
    return { status: "setup_required", provider, reason: "database" };
  }
  try {
    const saved = await database
      .prepare(
        `SELECT id, item_count AS itemCount, fetched_at AS fetchedAt,
                public_payload_json AS publicPayloadJson
         FROM connector_snapshots
         WHERE provider = ? AND status = 'ready'
         ORDER BY fetched_at DESC, id DESC
         LIMIT 2`,
      )
      .bind(provider)
      .all<{
        id: string;
        itemCount: number;
        fetchedAt: string;
        publicPayloadJson: string;
      }>();
    const newest = saved.results?.[0];
    const previous = saved.results?.[1];
    if (!newest || !previous) {
      return { status: "unavailable", provider, reason: "no_previous" };
    }
    const restored = parseStoredConnectorPublicPayload(
      provider,
      previous.publicPayloadJson,
    );
    if (!restored || mayNamePrivateBooks(provider, restored.coverage)) {
      return { status: "unavailable", provider, reason: "previous_invalid" };
    }

    const now = new Date();
    const results = await database.batch([
      // A refresh that saves in between prunes the older copy, so requiring it
      // here keeps this from removing the wrong one.
      database
        .prepare(
          `DELETE FROM connector_snapshots
           WHERE id = ? AND provider = ?
             AND EXISTS (
               SELECT 1 FROM connector_snapshots
               WHERE id = ? AND status = 'ready'
             )
             AND NOT EXISTS (
               SELECT 1 FROM sync_runs
               WHERE provider = ? AND status = 'running' AND started_at >= ?
             )`,
        )
        .bind(
          newest.id,
          provider,
          previous.id,
          provider,
          new Date(now.getTime() - RUN_LOCK_WINDOW_MS).toISOString(),
        ),
      database
        .prepare(
          `INSERT INTO audit_log (
             id, actor_email, action, entity_type, entity_id, details_json, created_at
           )
           SELECT ?, ?, 'connector.refresh_undone', 'connector', ?, ?, ?
           WHERE EXISTS (SELECT 1 FROM connector_snapshots WHERE id = ?)
             AND NOT EXISTS (SELECT 1 FROM connector_snapshots WHERE id = ?)`,
        )
        .bind(
          crypto.randomUUID(),
          actorEmail,
          provider,
          JSON.stringify({ itemCount: Number(previous.itemCount) || 0 }),
          now.toISOString(),
          previous.id,
          newest.id,
        ),
    ]);
    if ((results[0]?.meta.changes ?? 0) !== 1) {
      return { status: "unavailable", provider, reason: "busy" };
    }
    return {
      status: "restored",
      provider,
      itemCount: Number(previous.itemCount) || 0,
      fetchedAt: previous.fetchedAt,
    };
  } catch {
    return { status: "setup_required", provider, reason: "database" };
  }
}
