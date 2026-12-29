"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  PublicConnectorProvider,
  StudioCollectionsView,
} from "@/lib/server/connectors";
import type { ConnectorHealth } from "@/lib/server/connectors/repository-contracts";
import { ConnectorControls, StravaConnectorControls } from "./ConnectorControls";
import {
  connectorLabels,
  PermissionSetupBanner,
} from "./PermissionSetupBanner";
import { studioConnectorActionLabel } from "./connectors/action-label";
import type { Environment, HeldRefresh } from "./connectors/model";
import { planRefreshAll, requestRefresh } from "./connectors/refresh-request";
import styles from "./studio.module.css";

type Props = {
  initialView: StudioCollectionsView;
  connectors: ConnectorHealth[];
  environment: Environment;
  encryptionConfigured: boolean;
  discogsCallbackUrl: string | null;
  myAnimeListCallbackUrl: string | null;
  spotifyCallbackUrl: string | null;
  steamStorageCountries: string | null;
  initialExpandedProvider: PublicConnectorProvider | null;
};

const callbackProviders = new Set<PublicConnectorProvider>([
  "myanimelist",
  "spotify",
  "discogs",
]);

type RefreshAllResult = {
  provider: PublicConnectorProvider;
  label: string;
  message: string;
  held: boolean;
};

function requiresIntervention(
  connector: StudioCollectionsView["connectors"][number],
): boolean {
  return connector.primaryAction !== "refresh" && connector.primaryAction !== "none";
}

export function StudioCollections({
  initialView,
  connectors,
  environment,
  encryptionConfigured,
  discogsCallbackUrl,
  myAnimeListCallbackUrl,
  spotifyCallbackUrl,
  steamStorageCountries,
  initialExpandedProvider,
}: Props) {
  const router = useRouter();
  const [expandedProvider, setExpandedProvider] =
    useState<PublicConnectorProvider | null>(initialExpandedProvider);
  const [workspaceMessage, setWorkspaceMessage] = useState("");
  const [heldRefreshes, setHeldRefreshes] = useState<
    Partial<Record<PublicConnectorProvider, HeldRefresh | null>>
  >({});
  const [refreshAllRuns, setRefreshAllRuns] = useState(0);
  const [refreshingLabel, setRefreshingLabel] = useState<string | null>(null);
  const [refreshResults, setRefreshResults] = useState<RefreshAllResult[]>([]);
  const pendingFocus = useRef<PublicConnectorProvider | "summary" | null>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Partial<Record<PublicConnectorProvider, HTMLElement | null>>>(
    {},
  );

  useEffect(() => {
    if (!initialExpandedProvider || !callbackProviders.has(initialExpandedProvider)) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      const row = rowRefs.current[initialExpandedProvider];
      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      row?.scrollIntoView({
        block: "center",
        behavior: reduceMotion ? "auto" : "smooth",
      });
      row?.querySelector<HTMLElement>("summary")?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [initialExpandedProvider]);

  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    const frame = window.requestAnimationFrame(() => {
      const element =
        target === "summary"
          ? summaryRef.current
          : rowRefs.current[target]?.querySelector<HTMLElement>(
              "[data-studio-primary-action]:not(:disabled)",
            ) ?? rowRefs.current[target]?.querySelector<HTMLElement>("summary");
      if (!element) return;
      pendingFocus.current = null;
      element.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [initialView]);

  const attention = useMemo(
    () => initialView.connectors.filter(requiresIntervention),
    [initialView.connectors],
  );
  const genericByProvider = useMemo(
    () => new Map(connectors.map((connector) => [connector.provider, connector])),
    [connectors],
  );
  const approvals = initialView.approvals;
  const attentionCount = initialView.summary.needsAction;

  async function reloadPermissions(message?: string): Promise<void> {
    if (message) setWorkspaceMessage(message);
    pendingFocus.current = "summary";
    router.refresh();
  }

  async function reloadProvider(
    provider: PublicConnectorProvider,
    message?: string,
  ): Promise<void> {
    if (message) setWorkspaceMessage(message);
    pendingFocus.current = provider;
    router.refresh();
  }

  function setHeldRefresh(
    provider: PublicConnectorProvider,
    held: HeldRefresh | null,
  ): void {
    setHeldRefreshes((current) => ({ ...current, [provider]: held }));
  }

  /** One provider at a time, so each result appears as it arrives. */
  async function refreshAll(): Promise<void> {
    if (refreshingLabel !== null) return;
    let stopped = false;
    setRefreshAllRuns((runs) => runs + 1);
    setRefreshResults([]);
    for (const step of planRefreshAll(initialView.connectors, Date.now())) {
      let message = step.skipped;
      let held = false;
      if (!message && stopped) {
        message = "Not refreshed. Reload Studio, then try again.";
      }
      if (!message) {
        setRefreshingLabel(step.label);
        const outcome = await requestRefresh(step.provider, environment);
        setHeldRefresh(step.provider, outcome.held);
        message = outcome.message;
        held = outcome.held !== null;
        stopped = outcome.stopsOthers;
      }
      const { provider, label } = step;
      const result = { provider, label, message, held };
      setRefreshResults((current) => [...current, result]);
    }
    setRefreshingLabel(null);
    router.refresh();
  }

  function selectProvider(
    provider: PublicConnectorProvider,
    target: "summary" | "permission" = "summary",
  ): void {
    setExpandedProvider(provider);
    window.requestAnimationFrame(() => {
      const row = rowRefs.current[provider];
      const permission =
        target === "permission"
          ? row?.querySelector<HTMLElement>("[data-studio-permission]")
          : null;
      // A live collection keeps its permission record under Advanced.
      const enclosing = permission?.closest("details");
      if (enclosing) enclosing.open = true;
      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      (permission ?? row)?.scrollIntoView({
        block: "center",
        behavior: reduceMotion ? "auto" : "smooth",
      });
      (
        permission?.querySelector<HTMLElement>("input, button") ??
        row?.querySelector<HTMLElement>("[data-studio-review]") ??
        row?.querySelector<HTMLElement>("summary")
      )?.focus();
    });
  }

  if (initialView.status !== "ready" || !approvals) {
    return (
      <div className={styles.inlineNotice}>
        <strong>Collections are unavailable.</strong>
        <span>
          Configure the D1 binding and connector encryption key, then reopen
          Studio.
        </span>
      </div>
    );
  }

  return (
    <div className={styles.collectionsWorkspace}>
      <div className={styles.collectionsSummary} ref={summaryRef} tabIndex={-1}>
        <p aria-label={`${initialView.summary.live} live collections; ${attentionCount} need attention`}>
          <strong>{initialView.summary.live} live</strong>
          <span aria-hidden="true"> · </span>
          <span>{attentionCount} {attentionCount === 1 ? "needs" : "need"} attention</span>
        </p>
        <div className={styles.collectionsRefresh}>
          <small>Refreshes run only when selected here.</small>
          <button
            className={styles.quietButton}
            type="button"
            // Not `disabled`, which would drop keyboard focus mid-refresh.
            aria-disabled={refreshingLabel !== null}
            disabled={!connectors.some((connector) => connector.configured)}
            onClick={() => void refreshAll()}
          >
            {refreshingLabel ? `Refreshing ${refreshingLabel}…` : "Refresh all"}
          </button>
        </div>
      </div>

      <div role="status" aria-live="polite">
        {refreshResults.length > 0 ? (
          <ul className={styles.refreshResults} aria-label="Refresh results">
            {refreshResults.map((result) => (
              <li key={result.provider}>
                <strong>{result.label}</strong>
                <span>{result.message}</span>
                {result.held ? (
                  <button
                    className={styles.textButton}
                    type="button"
                    onClick={() => selectProvider(result.provider)}
                  >
                    Review
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {attention.length > 0 ? (
        <nav className={styles.collectionsActionStrip} aria-label="Collections needing attention">
          {attention.map((connector) => (
            <button
              type="button"
              key={connector.provider}
              onClick={() => selectProvider(connector.provider)}
            >
              <span>{connector.stream} · {connectorLabels[connector.provider]}</span>
              <strong>{studioConnectorActionLabel(connector)}</strong>
            </button>
          ))}
        </nav>
      ) : null}

      <PermissionSetupBanner
        overview={approvals}
        onUpdated={reloadPermissions}
        onSelectProvider={(provider) => selectProvider(provider, "permission")}
      />

      <div className={styles.connectorGrid}>
        {initialView.connectors.map((connectorView) => {
          const approvalEntry = approvals.providers.find(
            (entry) => entry.provider === connectorView.provider,
          );
          const common = {
            view: connectorView,
            approvalOverview: approvals,
            expanded: expandedProvider === connectorView.provider,
            onExpandedChange: (expanded: boolean) =>
              setExpandedProvider((current) =>
                expanded
                  ? connectorView.provider
                  : current === connectorView.provider
                    ? null
                    : current,
              ),
            onPermissionUpdated: (message?: string) =>
              reloadProvider(connectorView.provider, message),
            heldRefresh: heldRefreshes[connectorView.provider] ?? null,
            onHeldRefreshChange: (held: HeldRefresh | null) => {
              setHeldRefresh(connectorView.provider, held);
              // The row now says what happened, so drop the earlier result.
              setRefreshResults((current) =>
                current.filter(
                  ({ provider }) => provider !== connectorView.provider,
                ),
              );
            },
            refreshAllRuns,
          };

          return (
            <div
              key={connectorView.provider}
              ref={(node) => {
                rowRefs.current[connectorView.provider] = node;
              }}
            >
              {connectorView.provider === "strava" ? (
                <StravaConnectorControls
                  environment={environment}
                  approval={approvalEntry?.approval ?? null}
                  missingScopes={approvalEntry?.missingScopes ?? []}
                  {...common}
                />
              ) : (
                <ConnectorControls
                  connector={genericByProvider.get(connectorView.provider)!}
                  environment={environment}
                  encryptionConfigured={encryptionConfigured}
                  discogsCallbackUrl={discogsCallbackUrl}
                  myAnimeListCallbackUrl={myAnimeListCallbackUrl}
                  spotifyCallbackUrl={spotifyCallbackUrl}
                  steamStorageCountries={steamStorageCountries}
                  {...common}
                />
              )}
            </div>
          );
        })}
      </div>
      {workspaceMessage ? (
        <p className={styles.workspaceMessage} role="status" aria-live="polite">
          {workspaceMessage}
        </p>
      ) : null}
    </div>
  );
}
