/**
 * MCP tool executor.
 *
 * Runs a tool against the OPC REST API using the user's PAT (which the route
 * layer already validated), and writes an audit row to mcp_tool_calls.
 *
 * The executor proxies through the public HTTP API (rather than calling
 * service functions directly) for two reasons:
 *   1. We get all existing validation, audit, RLS and side-effects "for free"
 *   2. The exact same execution path is used by the stdio package and any
 *      future remote MCP clients — no behavioural drift between them.
 */
import { getAdminClient } from "@/lib/supabase/admin";
import { findTool, type McpToolDef } from "@/lib/mcp/registry";
import { validateToolArgs } from "@/lib/mcp/validate";
import { hasScope, type PATOwner } from "@/lib/auth/pat";

export interface ExecuteContext {
  owner: PATOwner;
  rawToken: string;
  baseUrl: string;
}

export interface ExecuteResult {
  ok: boolean;
  status: number;
  data?: unknown;
  error?: string;
}

function fillQuery(query: Record<string, string | number | boolean | undefined> | undefined): string {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null) continue;
    params.set(k, String(v));
  }
  const s = params.toString();
  return s ? `?${s}` : "";
}

export async function executeTool(
  toolName: string,
  args: Record<string, unknown>,
  ctx: ExecuteContext
): Promise<ExecuteResult> {
  const started = Date.now();
  const tool = findTool(toolName);

  if (!tool) {
    await logCall(ctx, toolName, args, "error", "unknown tool", Date.now() - started);
    return { ok: false, status: 404, error: `Unknown tool: ${toolName}` };
  }

  // Scope check
  if (!hasScope(ctx.owner.scopes, tool.scope)) {
    await logCall(ctx, toolName, args, "denied", `missing scope ${tool.scope}`, Date.now() - started);
    return {
      ok: false,
      status: 403,
      error: `This token does not have the required scope: ${tool.scope}`,
    };
  }

  // Per-token tool allowlist
  if (
    ctx.owner.allowedTools &&
    ctx.owner.allowedTools.length > 0 &&
    !ctx.owner.allowedTools.includes(tool.name)
  ) {
    await logCall(ctx, toolName, args, "denied", "tool not in allowlist", Date.now() - started);
    return {
      ok: false,
      status: 403,
      error: `This token is not permitted to call ${tool.name}`,
    };
  }

  // Validate against the declared schema before we build the call. Without
  // this, `enum` and `required` are only advice — a model that ignores them
  // reaches the REST layer and gets back a raw database error instead of a
  // message naming the values the tool actually accepts.
  const validated = validateToolArgs(tool, args);
  if (!validated.ok) {
    await logCall(ctx, toolName, args, "error", validated.error ?? "invalid arguments", Date.now() - started);
    return { ok: false, status: 400, error: validated.error };
  }
  const safeArgs = validated.args ?? args;

  const built = tool.build(safeArgs);
  const url = `${ctx.baseUrl}${built.path}${fillQuery(built.query)}`;

  try {
    const res = await fetch(url, {
      method: tool.method,
      headers: {
        Authorization: `Bearer ${ctx.rawToken}`,
        // Routes that also serve browser form posts content-negotiate on this
        // header — without it they answer with a redirect to an HTML page.
        Accept: "application/json",
        ...(built.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: built.body !== undefined ? JSON.stringify(built.body) : undefined,
    });

    const contentType = res.headers.get("content-type") ?? "";
    let payload: unknown;
    if (contentType.includes("application/json")) {
      payload = await res.json().catch(() => null);
    } else {
      payload = await res.text().catch(() => "");
    }

    // A JSON API that answers with HTML is always a bug (an auth redirect, an
    // error page, a 404 from a missing route). Surface it as an error rather
    // than handing the model a page of markup as if it were the result.
    if (typeof payload === "string" && /^\s*<(!doctype|html)/i.test(payload)) {
      const msg = `The endpoint for ${toolName} returned an HTML page instead of JSON (HTTP ${res.status}). This usually means the request was redirected to a sign-in page or the route does not exist.`;
      await logCall(ctx, toolName, args, "error", msg, Date.now() - started);
      return { ok: false, status: res.status === 200 ? 502 : res.status, error: msg };
    }

    if (!res.ok) {
      const msg =
        (typeof payload === "object" && payload && "error" in payload
          ? String((payload as { error: unknown }).error)
          : null) ?? `HTTP ${res.status}`;
      await logCall(ctx, toolName, args, "error", msg, Date.now() - started);
      return { ok: false, status: res.status, error: msg, data: payload };
    }

    await logCall(ctx, toolName, args, "ok", null, Date.now() - started);
    return { ok: true, status: res.status, data: payload };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await logCall(ctx, toolName, args, "error", msg, Date.now() - started);
    return { ok: false, status: 500, error: msg };
  }
}

async function logCall(
  ctx: ExecuteContext,
  toolName: string,
  args: Record<string, unknown>,
  status: "ok" | "denied" | "error",
  errorMessage: string | null,
  durationMs: number
) {
  try {
    const admin = getAdminClient();
    await admin.from("mcp_tool_calls").insert({
      user_id: ctx.owner.userId,
      token_id: ctx.owner.tokenId ?? null,
      agent_kind: ctx.owner.agentKind ?? null,
      tool_name: toolName,
      arguments: args ?? {},
      status,
      error_message: errorMessage,
      duration_ms: durationMs,
    });
  } catch (err) {
    // Audit log is best-effort — never break the actual tool call
    console.error("[mcp/executor] failed to write audit log:", err);
  }
}

export type { McpToolDef };
