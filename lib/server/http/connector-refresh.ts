import {
  isConnectorProvider,
  refreshConnector,
  undoConnectorRefresh,
  type ConnectorProvider,
} from "@/lib/server/connectors";
import {
  authorizeOwnerApi,
  rejectCrossOriginWrite,
} from "@/lib/server/owner-auth";
import { readBoundedJsonBody } from "@/lib/server/request-security";
import {
  connectorRefreshResponse,
  connectorUndoResponse,
} from "./connector-refresh-response";

type RouteContext = {
  params: Promise<{ provider: string }>;
};

const PRIVATE_HEADERS = { "cache-control": "private, no-store" };
const REVIEW_ID = /^[0-9a-f]{32}$/;

async function ownerConnector(
  request: Request,
  context: RouteContext,
): Promise<
  | { ok: true; provider: ConnectorProvider; email: string }
  | { ok: false; response: Response }
> {
  const crossOrigin = rejectCrossOriginWrite(request);
  if (crossOrigin) return { ok: false, response: crossOrigin };

  const authorization = await authorizeOwnerApi();
  if (!authorization.ok) return { ok: false, response: authorization.response };

  const { provider } = await context.params;
  return isConnectorProvider(provider)
    ? { ok: true, provider, email: authorization.user.email }
    : {
        ok: false,
        response: Response.json(
          { error: "Unknown connector." },
          { status: 404, headers: PRIVATE_HEADERS },
        ),
      };
}

/**
 * An ordinary refresh sends no body. Accepting a held one sends back the id of
 * the review the owner was shown, so nothing else can be accepted by mistake.
 */
async function confirmedReview(
  request: Request,
): Promise<{ ok: true; id: string | null } | { ok: false; response: Response }> {
  if (!request.headers.has("content-type")) return { ok: true, id: null };
  const parsed = await readBoundedJsonBody(request, { maxBytes: 256 });
  if (!parsed.ok) return parsed;
  const body = parsed.value;
  if (
    typeof body === "object" &&
    body !== null &&
    !Array.isArray(body) &&
    Object.keys(body).every((key) => key === "confirm")
  ) {
    const { confirm } = body as { confirm?: unknown };
    if (confirm === undefined) return { ok: true, id: null };
    if (typeof confirm === "string" && REVIEW_ID.test(confirm)) {
      return { ok: true, id: confirm };
    }
  }
  return {
    ok: false,
    response: Response.json(
      { error: "The refresh request is invalid.", code: "invalid_request" },
      { status: 400, headers: PRIVATE_HEADERS },
    ),
  };
}

export async function connectorRefreshPost(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const owner = await ownerConnector(request, context);
  if (!owner.ok) return owner.response;
  const confirmed = await confirmedReview(request);
  if (!confirmed.ok) return confirmed.response;

  const result = await refreshConnector(
    owner.provider,
    "manual",
    owner.email,
    confirmed.id,
  );
  return connectorRefreshResponse(result);
}

/** Undoes the last refresh by returning to the snapshot retained before it. */
export async function connectorRefreshDelete(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const owner = await ownerConnector(request, context);
  if (!owner.ok) return owner.response;
  return connectorUndoResponse(
    await undoConnectorRefresh(owner.provider, owner.email),
  );
}
