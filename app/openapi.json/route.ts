/**
 * Machine-readable OpenAPI 3.1 spec for the OPC Suite REST API, served at
 * /openapi.json so AI agents, ChatGPT Actions and integration tools can
 * discover and consume the API. See lib/a2a/openapi.ts.
 */
import { NextRequest } from "next/server";
import { resolveBaseUrl } from "@/lib/oauth/base-url";
import { buildOpenApiSpec } from "@/lib/a2a/openapi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const base = resolveBaseUrl(req);
  return Response.json(buildOpenApiSpec(base), {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, max-age=3600",
    },
  });
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
    },
  });
}
