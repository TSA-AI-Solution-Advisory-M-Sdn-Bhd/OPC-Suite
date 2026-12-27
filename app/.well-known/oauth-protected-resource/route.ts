/**
 * RFC 9728 — Protected Resource Metadata.
 *
 * Tells MCP clients which authorization server they should use to obtain a
 * bearer token for /api/mcp. We are both the resource and the authorization
 * server, so we point at our own /.well-known/oauth-authorization-server.
 */
import { NextRequest } from "next/server";
import { resolveBaseUrl } from "@/lib/oauth/base-url";
import { MCP_SCOPES } from "@/lib/auth/pat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const base = resolveBaseUrl(req);

  return Response.json({
    resource: `${base}/api/mcp`,
    authorization_servers: [base],
    bearer_methods_supported: ["header"],
    resource_documentation: `${base}/dashboard/settings/developer`,
    scopes_supported: [...MCP_SCOPES, "all"],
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
