/**
 * Hosted MCP endpoint — Streamable HTTP transport.
 *
 * Authentication: Bearer PAT (`opc_pat_…`) in the Authorization header.
 * The user generates their own PAT in /dashboard/settings/developer.
 *
 * Compatible MCP clients (point them at this URL):
 *   - Claude Desktop  (Settings → Developer → Add MCP server, type: HTTP)
 *   - Claude.ai web   (Connectors with custom URL)
 *   - Cursor          (.cursor/mcp.json with type: "http")
 *   - Cline / Continue
 *   - OpenAI Codex CLI via the bundled stdio bridge
 */
import { NextRequest } from "next/server";
import { validatePAT, isPAT, type PATOwner } from "@/lib/auth/pat";
import { isOAuthAccessToken, validateOAuthAccessToken } from "@/lib/auth/oauth-token";
import { handleMcpRequest } from "@/lib/mcp/handler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function unauthorized(req: NextRequest, message = "Unauthorized") {
  // RFC 9728 expects a `resource_metadata` parameter in the WWW-Authenticate
  // header so MCP clients can discover OAuth metadata after a 401.
  const proto = req.headers.get("x-forwarded-proto") ?? "https";
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "localhost:3000";
  const base = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ?? `${proto}://${host}`;
  return new Response(JSON.stringify({ error: message }), {
    status: 401,
    headers: {
      "Content-Type": "application/json",
      "WWW-Authenticate": `Bearer realm="opc-mcp", resource_metadata="${base}/.well-known/oauth-protected-resource"`,
    },
  });
}

async function resolveOwner(token: string): Promise<PATOwner | null> {
  if (isPAT(token)) return validatePAT(token);
  if (isOAuthAccessToken(token)) return validateOAuthAccessToken(token);
  return null;
}

function extractToken(req: NextRequest): string | null {
  const auth = req.headers.get("authorization") ?? "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  // Some MCP clients use an `Mcp-Token` header
  const alt = req.headers.get("mcp-token") ?? req.headers.get("x-api-key");
  return alt ? alt.trim() : null;
}

function baseUrlFromRequest(req: NextRequest): string {
  const env = process.env.NEXT_PUBLIC_APP_URL;
  if (env && env.startsWith("http")) return env.replace(/\/$/, "");
  const proto = req.headers.get("x-forwarded-proto") ?? "https";
  const host = req.headers.get("host") ?? "localhost:3000";
  return `${proto}://${host}`;
}

export async function POST(req: NextRequest) {
  const token = extractToken(req);
  if (!token) return unauthorized(req);

  const owner = await resolveOwner(token);
  if (!owner) return unauthorized(req, "Invalid or revoked token");

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return new Response(
      JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  // Support batched requests per JSON-RPC 2.0
  if (Array.isArray(body)) {
    const responses = await Promise.all(
      body.map((entry) =>
        handleMcpRequest(entry, {
          owner,
          rawToken: token,
          baseUrl: baseUrlFromRequest(req),
        })
      )
    );
    const filtered = responses.filter((r) => r !== null);
    if (filtered.length === 0) return new Response(null, { status: 204 });
    return Response.json(filtered);
  }

  const response = await handleMcpRequest(body, {
    owner,
    rawToken: token,
    baseUrl: baseUrlFromRequest(req),
  });

  if (response === null) {
    return new Response(null, { status: 204 });
  }
  return Response.json(response);
}

// Some clients probe with GET to verify the endpoint exists.
export async function GET(req: NextRequest) {
  const token = extractToken(req);
  if (!token) return unauthorized(req);
  const owner = await resolveOwner(token);
  if (!owner) return unauthorized(req, "Invalid or revoked token");

  return Response.json({
    server: "opc-mcp",
    version: "0.1.0",
    protocolVersion: "2025-03-26",
    transport: "streamable-http",
    user: { id: owner.userId, email: owner.email },
    scopes: owner.scopes ?? ["all"],
  });
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, Mcp-Token, X-Api-Key",
      "Access-Control-Max-Age": "86400",
    },
  });
}
