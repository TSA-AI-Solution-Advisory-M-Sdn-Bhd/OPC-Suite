import { MCP_SCOPES } from "@/lib/auth/pat";

const ALL_SCOPES = new Set<string>([...MCP_SCOPES, "all"]);

/**
 * Parse a space-delimited "scope" string from an OAuth request, dedupe, and
 * filter out unknown values. Returns the canonical scope array.
 */
export function parseRequestedScopes(raw: string | null | undefined): string[] {
  if (!raw) return ["all"];
  const parts = raw.split(/\s+/).filter(Boolean);
  const cleaned = parts.filter((p) => ALL_SCOPES.has(p));
  return cleaned.length > 0 ? Array.from(new Set(cleaned)) : ["all"];
}

/**
 * Group scopes by resource for display on the consent screen.
 */
export function describeScope(scope: string): { resource: string; permission: "read" | "write" | "use" | "all" } {
  if (scope === "all") return { resource: "All OPC data", permission: "all" };
  const [resource, permission] = scope.split(".");
  if (permission === "read" || permission === "write") {
    return { resource, permission };
  }
  return { resource: scope, permission: "use" };
}
