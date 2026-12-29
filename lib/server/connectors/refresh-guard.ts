import type { RefreshReview } from "./repository-contracts";
import { ConnectorFetchError, type ConnectorProvider } from "./types";

/**
 * A provider can answer successfully with far less than the owner has: an
 * outage, a changed privacy setting, or a sign-in to another account. These
 * checks hold such a refresh, so the live copy stays up until the owner decides.
 */
const HELD_LOSS_MINIMUM = 5;
const HELD_LOSS_RATIO = 0.2;

export type AcceptedSnapshot = {
  id: string;
  itemCount: number;
  payload: Record<string, unknown>;
};

type HeldReason = Omit<RefreshReview, "id">;

/** Thrown to stop a refresh before anything is saved. */
export class RefreshHeldError extends ConnectorFetchError {
  readonly review: RefreshReview;

  constructor(review: RefreshReview) {
    super("The refresh is waiting for the owner to review it.", {
      code: "needs_review",
    });
    this.review = review;
  }
}

/** The newest accepted snapshot, read leniently so older formats still compare. */
export async function acceptedSnapshot(
  database: D1Database,
  provider: ConnectorProvider,
): Promise<AcceptedSnapshot | null> {
  const row = await database
    .prepare(
      `SELECT id, item_count AS itemCount,
              public_payload_json AS publicPayloadJson
       FROM connector_snapshots
       WHERE provider = ? AND status = 'ready'
       ORDER BY fetched_at DESC, id DESC
       LIMIT 1`,
    )
    .bind(provider)
    .first<{ id: string; itemCount: number; publicPayloadJson: string }>();
  if (!row) return null;
  let payload: unknown = null;
  try {
    payload = JSON.parse(row.publicPayloadJson) as unknown;
  } catch {
    // An unreadable copy has no known account, so the next refresh is held.
  }
  return {
    id: row.id,
    itemCount: Number(row.itemCount) || 0,
    payload:
      typeof payload === "object" && payload !== null && !Array.isArray(payload)
        ? (payload as Record<string, unknown>)
        : {},
  };
}

function profileKey(payload: Record<string, unknown>): string | null {
  return typeof payload.profileUrl === "string"
    ? payload.profileUrl.toLowerCase()
    : null;
}

function playedGameCount(payload: Record<string, unknown>): number | null {
  const totals = payload.totals as { playedGameCount?: unknown } | undefined;
  return typeof totals?.playedGameCount === "number"
    ? totals.playedGameCount
    : null;
}

function losesTooMuch(current: number, next: number): boolean {
  const lost = current - next;
  return (
    (next === 0 && current > 0) ||
    (lost >= HELD_LOSS_MINIMUM && lost > current * HELD_LOSS_RATIO)
  );
}

/** Why this result should not replace the live copy without the owner. */
export function heldRefreshReason(
  current: AcceptedSnapshot,
  next: { payload: Record<string, unknown>; itemCount: number },
): HeldReason | null {
  const counts = { currentCount: current.itemCount, nextCount: next.itemCount };
  if (profileKey(current.payload) !== profileKey(next.payload)) {
    return { reason: "account_changed", ...counts };
  }
  if (losesTooMuch(current.itemCount, next.itemCount)) {
    return { reason: "fewer_items", ...counts };
  }
  const currentPlayed = playedGameCount(current.payload);
  const nextPlayed = playedGameCount(next.payload);
  return currentPlayed !== null &&
    nextPlayed !== null &&
    losesTooMuch(currentPlayed, nextPlayed)
    ? {
        reason: "fewer_played",
        currentCount: currentPlayed,
        nextCount: nextPlayed,
      }
    : null;
}

/**
 * Names exactly what the owner was shown. Confirming sends the id back, and any
 * other credential, live copy, account, or count produces a different one.
 */
export async function refreshReviewId(
  parts: ReadonlyArray<string | number | null>,
): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(parts)),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}

/** Whether a refresh brought anything new, ignoring its own timestamps. */
export function sameCollection(
  current: AcceptedSnapshot,
  next: Record<string, unknown>,
): boolean {
  const saved = { ...current.payload };
  delete saved.syncedAt;
  delete saved.freshUntil;
  return JSON.stringify(saved) === JSON.stringify(next);
}
