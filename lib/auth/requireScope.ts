/**
 * Opt-in scope enforcement for REST routes hit by Personal API Tokens.
 *
 * Cookie-authenticated sessions (the user's own browser) always pass — scopes
 * only constrain what a PAT-issued caller can do. This keeps the wizard for
 * scoping AI agents from breaking any of the user's own UI flows.
 *
 * Usage:
 *
 *   export async function GET(req: NextRequest) {
 *     const guard = await requireScope(req, "contacts.read");
 *     if (guard) return guard;
 *     // ...continue
 *   }
 */
import { NextRequest, NextResponse } from "next/server";
import { hasScope, isPAT, validatePAT, type McpScope } from "@/lib/auth/pat";

/**
 * Returns `null` if the request may proceed, or a 4xx Response otherwise.
 *
 * - Cookie sessions / missing Authorization header → pass through (route's own
 *   auth check still runs; UI flows are unaffected).
 * - PAT present but invalid/revoked → 401.
 * - PAT valid but scope missing → 403.
 */
export async function requireScope(
  req: Pick<NextRequest, "headers">,
  scope: McpScope
): Promise<Response | null> {
  const auth = req.headers.get("authorization") ?? "";
  if (!auth.toLowerCase().startsWith("bearer ")) return null;

  const token = auth.slice(7).trim();
  if (!isPAT(token)) return null;

  const owner = await validatePAT(token);
  if (!owner) {
    return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  }

  if (!hasScope(owner.scopes, scope)) {
    return NextResponse.json(
      { error: `This token is missing the required scope: ${scope}` },
      { status: 403 }
    );
  }

  return null;
}
