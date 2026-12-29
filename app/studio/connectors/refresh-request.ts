import type { StudioConnectorView } from "@/lib/server/connectors";
import type { RefreshReview } from "@/lib/server/connectors/repository-contracts";
import { formatTimestamp } from "./format-timestamp";
import type { ApiResult, Environment, HeldRefresh } from "./model";
import { connectorMutationShouldReconcile } from "./mutation-policy";

/** What one refresh did, in the words Studio shows the owner. */
export type RefreshOutcome = {
  status: string | undefined;
  message: string;
  held: HeldRefresh | null;
  /** A different collection was saved, so there is something to undo. */
  updated: boolean;
  retryNotBefore: string | null;
  /** Studio's saved state may have changed, so the page should reload it. */
  reconcile: boolean;
  /** The session or connection failed, so another request would fail too. */
  stopsOthers: boolean;
};

const REQUEST_FAILED =
  "The refresh request could not be completed. No new snapshot was saved; any previously accepted snapshot remains unchanged.";

function count(value: number, noun = "item"): string {
  return `${value.toLocaleString("en-US")} ${noun}${value === 1 ? "" : "s"}`;
}

function completedMessage(result: ApiResult, environment: Environment): string {
  const saved =
    environment === "local" ? "Local snapshot updated" : "Snapshot updated";
  const { itemCount, previousItemCount } = result;
  if (typeof itemCount !== "number") return `${saved}.`;
  if (result.changed === false) {
    return `Nothing new since the last refresh · ${count(itemCount)}.`;
  }
  const difference =
    typeof previousItemCount === "number" && previousItemCount !== itemCount
      ? `, ${itemCount > previousItemCount ? "up" : "down"} from ${previousItemCount.toLocaleString("en-US")}`
      : "";
  return `${saved} · ${count(itemCount)}${difference}.`;
}

export function describeRefresh(
  response: { ok: boolean; status: number },
  result: ApiResult,
  environment: Environment,
): RefreshOutcome {
  const retryNotBefore =
    typeof result.retryNotBefore === "string" &&
    Number.isFinite(Date.parse(result.retryNotBefore))
      ? result.retryNotBefore
      : null;
  const outcome = {
    status: result.status,
    held: null,
    updated: result.status === "complete" && result.changed !== false,
    retryNotBefore,
    reconcile: connectorMutationShouldReconcile("refresh", result.status),
    stopsOthers: response.status === 401 || response.status === 403,
  };

  if (result.status === "needs_review" && result.review) {
    const message =
      result.error ?? "This refresh did not look right, so nothing was saved.";
    return { ...outcome, message, held: { review: result.review, message } };
  }
  if (!response.ok) {
    return {
      ...outcome,
      message: retryNotBefore
        ? `The provider is limiting requests. Try again after ${formatTimestamp(retryNotBefore)}. No new snapshot was saved; the previous snapshot is unchanged.`
        : result.error ?? `Request failed (${response.status}).`,
    };
  }
  if (result.status === "already_running") {
    return {
      ...outcome,
      message: "A refresh is already running. Check again in a moment.",
    };
  }
  if (result.status === "not_due") {
    return {
      ...outcome,
      message: retryNotBefore
        ? `The collection is not due, so no provider request was made. Refresh after ${formatTimestamp(retryNotBefore)}; the saved snapshot remains published.`
        : "The collection is not due, so no provider request was made. The saved snapshot remains published.",
    };
  }
  if (result.status === "withheld") {
    return {
      ...outcome,
      message: result.message ?? "Steam is not sharing this library.",
    };
  }
  return { ...outcome, message: completedMessage(result, environment) };
}

/** Sends one refresh. Pass the review id only when the owner accepted it. */
export async function requestRefresh(
  provider: string,
  environment: Environment,
  confirm: string | null = null,
): Promise<RefreshOutcome> {
  try {
    const response = await fetch(
      `/api/studio/connectors/${provider}/refresh`,
      confirm
        ? {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ confirm }),
          }
        : { method: "POST" },
    );
    const result = (await response.json().catch(() => ({}))) as ApiResult;
    return describeRefresh(response, result, environment);
  } catch {
    return {
      status: undefined,
      message: REQUEST_FAILED,
      held: null,
      updated: false,
      retryNotBefore: null,
      reconcile: false,
      stopsOthers: true,
    };
  }
}

/** The two ways to answer a held refresh, and what accepting it changes. */
export function reviewChoices(reason: RefreshReview["reason"]): {
  detail: string;
  accept: string;
  keep: string;
} {
  switch (reason) {
    case "account_changed":
      return {
        detail:
          "Switching deletes the saved collection and takes it off Play. Then allow public use for the new account and refresh again.",
        accept: "Switch accounts",
        keep: "Keep the saved one",
      };
    case "fewer_items":
      return {
        detail:
          "Save it if you removed items or made them private. Otherwise keep the saved collection and check the provider.",
        accept: "Save the smaller collection",
        keep: "Keep the saved one",
      };
    case "fewer_played":
      return {
        detail:
          "Steam can hide play time even when the games are visible. Save it only if this is right.",
        accept: "Save this refresh",
        keep: "Keep the saved one",
      };
    case "not_visible":
      return {
        detail:
          "Hiding deletes the saved library and takes it off Play until a later refresh finds games.",
        accept: "Hide Steam games",
        keep: "Keep the saved library",
      };
  }
}

export type RefreshAllStep = {
  provider: StudioConnectorView["provider"];
  label: string;
  /** Why this collection is left out, or null when it will be refreshed. */
  skipped: string | null;
};

function skipReason(view: StudioConnectorView, now: number): string | null {
  const { retryNotBefore } = view.snapshot;
  if (retryNotBefore && Date.parse(retryNotBefore) > now) {
    return `Skipped. It can refresh after ${formatTimestamp(retryNotBefore)}.`;
  }
  switch (view.primaryAction) {
    case "sync":
    case "refresh":
    case "retry":
    case "wait_retry":
    case "publish":
      return null;
    case "none":
      return "Skipped. A refresh is already running.";
    case "reauthorize":
    case "continue_authorization":
      return "Skipped. Authorize the account again first.";
    case "replace_credential":
      return "Skipped. Replace its credential first.";
    case "record_public_permission":
      return "Skipped. Allow public use first.";
    case "connect":
    case "resolve_environment":
      return "Skipped. Finish its setup first.";
  }
}

/** Every connected collection with provider data, in the order Studio lists. */
export function planRefreshAll(
  views: ReadonlyArray<StudioConnectorView>,
  now: number,
): RefreshAllStep[] {
  return views
    .filter((view) => view.configured && view.provider !== "strava")
    .map((view) => ({
      provider: view.provider,
      label: view.label,
      skipped: skipReason(view, now),
    }));
}
