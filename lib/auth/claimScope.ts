/**
 * Per-claim-type scope enforcement.
 *
 * Returns and expense claims live in one `claims` table, told apart by
 * `claim_type` — customer/supplier are returns, employee are reimbursements.
 * They are separate dashboard modules, so a token can now be scoped to one
 * without the other. Because an MCP tool declares a single static scope, the
 * split cannot be expressed there: the tools ask for `claims.*` (which either
 * half satisfies, so the tool stays visible) and the real check happens here,
 * against the claim actually being touched.
 *
 * `claims.*` still grants both, so tokens issued before the split are
 * unaffected. Cookie sessions are unaffected too — scopes only constrain PATs.
 */
import { NextResponse } from "next/server";
import { hasScope, isPAT, validatePAT, type McpScope } from "@/lib/auth/pat";

export type ClaimType = "customer" | "supplier" | "employee";

/** Expense claims are the employee ones; everything else is a return. */
export function scopeForClaimType(
  claimType: string | null | undefined,
  action: "read" | "write"
): McpScope {
  return (claimType === "employee" ? `expenses.${action}` : `returns.${action}`) as McpScope;
}

/**
 * Returns `null` if the request may proceed, or a 403 otherwise.
 *
 * Mirrors `requireScope`: a request without a PAT (i.e. a browser session)
 * always passes, because module visibility rather than scopes governs the UI.
 */
export async function requireClaimScope(
  req: { headers: Headers },
  claimType: string | null | undefined,
  action: "read" | "write"
): Promise<Response | null> {
  const auth = req.headers.get("authorization") ?? "";
  if (!auth.toLowerCase().startsWith("bearer ")) return null;

  const token = auth.slice(7).trim();
  if (!isPAT(token)) return null;

  const owner = await validatePAT(token);
  if (!owner) return NextResponse.json({ error: "Invalid token" }, { status: 401 });

  const required = scopeForClaimType(claimType, action);
  if (hasScope(owner.scopes, required)) return null;

  const kind = claimType === "employee" ? "expense claim" : "return";
  return NextResponse.json(
    {
      error: `This token is missing the required scope: ${required}. That is the scope for ${kind}s — claims.${action} grants both returns and expense claims.`,
    },
    { status: 403 }
  );
}
