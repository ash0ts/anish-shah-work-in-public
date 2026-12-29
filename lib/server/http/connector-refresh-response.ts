import type {
  RefreshResult,
  RefreshReview,
  UndoRefreshResult,
} from "../connectors/repository-contracts";

const PRIVATE_HEADERS = { "cache-control": "private, no-store" };

function retryAfterSeconds(
  retryNotBefore: string,
  nowMilliseconds: number,
): number | null {
  const timestamp = Date.parse(retryNotBefore);
  if (!Number.isFinite(timestamp)) return null;
  return Math.max(1, Math.ceil((timestamp - nowMilliseconds) / 1_000));
}

/** What the owner is asked to decide, in the words Studio shows. */
function reviewMessage(review: RefreshReview): string {
  const current = review.currentCount.toLocaleString("en-US");
  const next = review.nextCount.toLocaleString("en-US");
  switch (review.reason) {
    case "account_changed":
      return "This refresh came from a different account than the saved collection. Nothing was saved.";
    case "fewer_items":
      return `This refresh found ${next} items, and the saved collection has ${current}. Nothing was saved.`;
    case "fewer_played":
      return `This refresh found ${next} played games, and the saved library has ${current}. Nothing was saved.`;
    case "not_visible":
      return "Steam returned no games. It does this when Game details are private, and sometimes by mistake. The saved library was kept.";
  }
}

function failureMessage(
  result: Extract<RefreshResult, { status: "failed" }>,
): string {
  switch (result.code) {
    case "account_changed":
      return "The provider account was switched, and the previous account's collection was removed. Allow public use for this account, then refresh again.";
    case "credential_expired":
    case "reauthorization_required":
      return "The provider credential needs to be renewed. No new snapshot was published; any previously accepted snapshot remains unchanged.";
    case "rate_limited":
      return `The provider is rate-limiting requests.${result.retryNotBefore ? ` Retry after ${result.retryNotBefore}.` : ""} No new snapshot was published; any previously accepted snapshot remains unchanged.`;
    case "public_payload_rejected":
      return "The provider responded, but no new snapshot passed public validation. Do not replace the credential; any previously accepted snapshot remains unchanged.";
    default:
      return "No new snapshot was published. Any previously accepted snapshot remains unchanged.";
  }
}

const SETUP_MESSAGES = {
  credential: "Connect this provider before refreshing it.",
  encryption_key: "Connector encryption is not configured.",
  storage_disclosure:
    "Configure the truthful Steam data storage-country disclosure before syncing.",
  database: "The site database is not ready.",
} as const;

function presentation(result: RefreshResult): {
  httpStatus: number;
  error?: string;
  message?: string;
} {
  switch (result.status) {
    case "complete":
      return { httpStatus: 200 };
    case "withheld":
      return {
        httpStatus: 200,
        message:
          "Steam is not sharing this library, so no Steam games are published. Make Profile and Game details public on Steam, then refresh.",
      };
    case "already_running":
    case "not_due":
      return { httpStatus: 202 };
    case "needs_review":
      return { httpStatus: 409, error: reviewMessage(result.review) };
    case "setup_required":
      return { httpStatus: 503, error: SETUP_MESSAGES[result.reason] };
    case "failed":
      return {
        httpStatus: result.code === "rate_limited" ? 429 : 424,
        error: failureMessage(result),
      };
  }
}

export function connectorRefreshResponse(
  result: RefreshResult,
  nowMilliseconds = Date.now(),
): Response {
  const { httpStatus, ...text } = presentation(result);
  const retryAfter =
    (result.status === "not_due" ||
      (result.status === "failed" && result.code === "rate_limited")) &&
    result.retryNotBefore
      ? retryAfterSeconds(result.retryNotBefore, nowMilliseconds)
      : null;

  return Response.json(
    { ...result, ...text },
    {
      status: httpStatus,
      headers: {
        ...PRIVATE_HEADERS,
        ...(retryAfter === null ? {} : { "retry-after": String(retryAfter) }),
      },
    },
  );
}

const UNDO_MESSAGES = {
  no_previous: "There is no earlier copy to go back to.",
  previous_invalid:
    "The earlier copy no longer passes public validation, so the current one was kept.",
  busy: "This collection is refreshing or just changed. Reload Studio, then try again.",
} as const;

export function connectorUndoResponse(result: UndoRefreshResult): Response {
  if (result.status === "restored") {
    return Response.json(result, { headers: PRIVATE_HEADERS });
  }
  return Response.json(
    {
      ...result,
      error:
        result.status === "unavailable"
          ? UNDO_MESSAGES[result.reason]
          : SETUP_MESSAGES[result.reason],
    },
    {
      status: result.status === "unavailable" ? 409 : 503,
      headers: PRIVATE_HEADERS,
    },
  );
}
