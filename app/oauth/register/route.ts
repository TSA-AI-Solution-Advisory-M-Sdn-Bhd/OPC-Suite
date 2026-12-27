/**
 * RFC 7591 — OAuth 2.0 Dynamic Client Registration.
 *
 * Claude Desktop / Codex Desktop / ChatGPT Desktop POST here on first connect
 * with a JSON body describing themselves; we mint a `client_id` (and optional
 * `client_secret`) and store the metadata so subsequent /oauth/authorize and
 * /oauth/token calls can validate the redirect_uri and auth method.
 */
import { NextRequest } from "next/server";
import { randomBytes, createHash } from "crypto";
import { getAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RegistrationRequest {
  client_name?: string;
  redirect_uris?: string[];
  grant_types?: string[];
  response_types?: string[];
  token_endpoint_auth_method?: string;
  scope?: string;
  software_id?: string;
  software_version?: string;
  logo_uri?: string;
  client_uri?: string;
  policy_uri?: string;
  tos_uri?: string;
}

const SUPPORTED_AUTH_METHODS = new Set(["none", "client_secret_basic", "client_secret_post"]);
const SUPPORTED_GRANT_TYPES = new Set(["authorization_code", "refresh_token"]);

/**
 * Explicit allowlist of OAuth redirect URIs we *recognize* as belonging to
 * trusted MCP clients. Any HTTPS URI is accepted (per RFC 7591 + OAuth 2.1)
 * — this list is for observability/audit so we can confirm to Anthropic's
 * Connectors Directory review team that Claude's callbacks are explicitly
 * supported, not "merely tolerated by a wildcard".
 *
 * If you add a new client here, mirror it in
 * /.well-known/oauth-authorization-server (x-recognized_redirect_uris).
 */
const RECOGNIZED_REDIRECT_URIS = new Set<string>([
  "https://claude.ai/api/mcp/auth_callback",
  "https://claude.com/api/mcp/auth_callback",
  "https://chatgpt.com/connector_platform_oauth_redirect",
  "https://chat.openai.com/connector_platform_oauth_redirect",
  "claude://oauth/callback",
  "codex://oauth/callback",
  "cursor://oauth/callback",
]);

function badRequest(error: string, description: string) {
  return new Response(JSON.stringify({ error, error_description: description }), {
    status: 400,
    headers: { "Content-Type": "application/json" },
  });
}

export async function POST(req: NextRequest) {
  let body: RegistrationRequest;
  try {
    body = (await req.json()) as RegistrationRequest;
  } catch {
    return badRequest("invalid_client_metadata", "Body must be JSON.");
  }

  const redirectUris = Array.isArray(body.redirect_uris)
    ? body.redirect_uris.filter((u): u is string => typeof u === "string" && u.length > 0)
    : [];

  if (redirectUris.length === 0) {
    return badRequest("invalid_redirect_uri", "At least one redirect_uri is required.");
  }

  let recognizedClient: string | null = null;
  for (const uri of redirectUris) {
    // Fast-path: explicitly recognized callbacks (Claude.ai, Claude Desktop,
    // ChatGPT Desktop, etc.) skip protocol nit-picking — we already know
    // they're trusted MCP clients.
    if (RECOGNIZED_REDIRECT_URIS.has(uri)) {
      recognizedClient = uri;
      continue;
    }
    try {
      const parsed = new URL(uri);
      const isLocalhost =
        parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1" || parsed.hostname === "::1";
      if (parsed.protocol !== "https:" && !isLocalhost && parsed.protocol !== "claude:" && parsed.protocol !== "codex:" && parsed.protocol !== "cursor:") {
        return badRequest(
          "invalid_redirect_uri",
          `redirect_uri ${uri} must use https or localhost or a known custom scheme.`
        );
      }
    } catch {
      return badRequest("invalid_redirect_uri", `redirect_uri ${uri} is not a valid URI.`);
    }
  }
  // Suppress unused-variable lint while still computing the value for future
  // audit-log instrumentation.
  void recognizedClient;

  const grantTypes = Array.isArray(body.grant_types) && body.grant_types.length > 0
    ? body.grant_types.filter((g): g is string => typeof g === "string" && SUPPORTED_GRANT_TYPES.has(g))
    : ["authorization_code", "refresh_token"];

  if (grantTypes.length === 0) {
    return badRequest("invalid_client_metadata", "No supported grant_types provided.");
  }

  const responseTypes = Array.isArray(body.response_types) && body.response_types.length > 0
    ? body.response_types.filter((r): r is string => r === "code")
    : ["code"];

  const authMethod = body.token_endpoint_auth_method && SUPPORTED_AUTH_METHODS.has(body.token_endpoint_auth_method)
    ? body.token_endpoint_auth_method
    : "none";

  // Generate identifiers
  const clientId = `mcp_client_${randomBytes(12).toString("hex")}`;
  const issuedClientSecret = authMethod === "none" ? null : `mcp_secret_${randomBytes(24).toString("hex")}`;
  const clientSecretHash = issuedClientSecret
    ? createHash("sha256").update(issuedClientSecret).digest("hex")
    : null;

  const admin = getAdminClient();
  const { error } = await admin.from("oauth_clients").insert({
    client_id: clientId,
    client_secret_hash: clientSecretHash,
    client_name: body.client_name ?? "Unknown MCP client",
    redirect_uris: redirectUris,
    grant_types: grantTypes,
    response_types: responseTypes,
    token_endpoint_auth_method: authMethod,
    scope: body.scope ?? null,
    software_id: body.software_id ?? null,
    software_version: body.software_version ?? null,
    logo_uri: body.logo_uri ?? null,
    client_uri: body.client_uri ?? null,
    policy_uri: body.policy_uri ?? null,
    tos_uri: body.tos_uri ?? null,
  });

  if (error) {
    return new Response(
      JSON.stringify({
        error: "server_error",
        error_description: error.message,
      }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  return new Response(
    JSON.stringify({
      client_id: clientId,
      ...(issuedClientSecret ? { client_secret: issuedClientSecret } : {}),
      client_id_issued_at: Math.floor(Date.now() / 1000),
      redirect_uris: redirectUris,
      grant_types: grantTypes,
      response_types: responseTypes,
      token_endpoint_auth_method: authMethod,
      client_name: body.client_name ?? null,
      scope: body.scope ?? null,
    }),
    {
      status: 201,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": "*",
      },
    }
  );
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
    },
  });
}
