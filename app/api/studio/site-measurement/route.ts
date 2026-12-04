import { authorizeOwnerApi, rejectCrossOriginWrite } from "@/lib/server/owner-auth";
import { readBoundedJsonBody } from "@/lib/server/request-security";
import { runtimeDatabase, runtimeSiteMeasurementConfigured } from "@/lib/server/runtime-env";
import { setSiteMeasurementEnabled } from "@/lib/server/site-measurement-settings";

const headers = { "cache-control": "private, no-store" };

export async function PUT(request: Request): Promise<Response> {
  if (!runtimeSiteMeasurementConfigured()) return new Response(null, { status: 404, headers });
  const crossOrigin = rejectCrossOriginWrite(request);
  if (crossOrigin) return crossOrigin;
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return new Response(null, { status: 403, headers });
  }
  const authorization = await authorizeOwnerApi();
  if (!authorization.ok) return authorization.response;
  const parsed = await readBoundedJsonBody(request, { maxBytes: 128 });
  if (!parsed.ok) return parsed.response;
  const value = parsed.value as { enabled?: unknown } | null;
  if (!value || typeof value.enabled !== "boolean" || Object.keys(value).length !== 1) {
    return Response.json({ error: "Choose whether to accept site measurements." }, { status: 400, headers });
  }
  const db = runtimeDatabase();
  if (!db) return new Response(null, { status: 503, headers });
  try {
    await setSiteMeasurementEnabled(db, value.enabled, authorization.user.email);
    return Response.json({ enabled: value.enabled }, { headers });
  } catch {
    return Response.json({ error: "Could not save measurement settings." }, { status: 503, headers });
  }
}
