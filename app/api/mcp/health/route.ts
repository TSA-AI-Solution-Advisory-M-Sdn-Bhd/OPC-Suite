/**
 * Lightweight connection-test endpoint used by the "Test connection" button
 * in the Developer settings page. Returns identity + available tool count.
 */
import { NextRequest } from "next/server";
import { validatePAT, isPAT, type PATOwner } from "@/lib/auth/pat";
import { isOAuthAccessToken, validateOAuthAccessToken } from "@/lib/auth/oauth-token";
import { toolsForScopes, catalogFingerprint } from "@/lib/mcp/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function resolveOwner(token: string): Promise<PATOwner | null> {
  if (isPAT(token)) return validatePAT(token);
  if (isOAuthAccessToken(token)) return validateOAuthAccessToken(token);
  return null;
}

export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";

  if (!token) {
    return Response.json(
      { ok: false, error: "Missing Bearer token" },
      { status: 401 }
    );
  }

  const owner = await resolveOwner(token);
  if (!owner) {
    return Response.json(
      { ok: false, error: "Token is invalid, revoked, or expired" },
      { status: 401 }
    );
  }

  const tools = toolsForScopes(owner.scopes, owner.allowedTools);

  return Response.json({
    ok: true,
    user: { id: owner.userId, email: owner.email },
    agent_kind: owner.agentKind,
    scopes: owner.scopes ?? ["all"],
    tool_count: tools.length,
    // Compare against what your MCP client is actually using. If these differ,
    // the client is serving a cached catalog and needs reconnecting — the
    // server itself is current.
    catalog: {
      fingerprint: catalogFingerprint(),
      delete_tool_count: tools.filter((t) => t.method === "DELETE").length,
    },
    tools: tools.map((t) => ({ name: t.name, scope: t.scope })),
  });
}
