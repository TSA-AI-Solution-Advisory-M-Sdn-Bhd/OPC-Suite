/**
 * RFC 8414 — OAuth 2.0 Authorization Server Metadata.
 *
 * Claude Desktop / Codex Desktop / ChatGPT Desktop fetch this endpoint when a
 * user enters our MCP URL. The response advertises which OAuth flows we
 * support (PKCE-only, authorization code grant) and where the auth/token
 * endpoints live.
 */
import { NextRequest } from "next/server";
import { resolveBaseUrl } from "@/lib/oauth/base-url";
import { MCP_SCOPES } from "@/lib/auth/pat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const base = resolveBaseUrl(req);

  return Response.json({
    issuer: base,
    authorization_endpoint: `${base}/oauth/authorize`,
    token_endpoint: `${base}/oauth/token`,
    registration_endpoint: `${base}/oauth/register`,
    revocation_endpoint: `${base}/oauth/revoke`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none", "client_secret_basic", "client_secret_post"],
    scopes_supported: [...MCP_SCOPES, "all"],
    service_documentation: `${base}/dashboard/settings/developer`,
    ui_locales_supported: ["en", "zh-CN", "ms"],
    // Non-standard hint for the Anthropic Connectors Directory reviewer:
    // these redirect URIs are explicitly recognized & accepted by our DCR
    // endpoint without any out-of-band approval. This is documentation only;
    // the wire-level allowlist lives in /oauth/register.
    "x-recognized_redirect_uris": [
      "https://claude.ai/api/mcp/auth_callback",
      "https://claude.com/api/mcp/auth_callback",
      "https://chatgpt.com/connector_platform_oauth_redirect",
      "https://chat.openai.com/connector_platform_oauth_redirect",
      "claude://oauth/callback",
      "codex://oauth/callback",
      "cursor://oauth/callback",
    ],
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
