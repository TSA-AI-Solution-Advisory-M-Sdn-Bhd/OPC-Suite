/**
 * MCP JSON-RPC handler used by both the hosted endpoint and the stdio bridge.
 *
 * Implements the subset of the MCP spec that real-world clients require:
 *   - initialize
 *   - tools/list
 *   - tools/call
 *   - ping
 *   - notifications/* (silently acknowledged)
 *
 * Designed to work with the "Streamable HTTP" transport (a single POST
 * returning JSON) — supported by Claude Desktop, Claude.ai, Cursor,
 * Cline, etc. when a remote MCP server URL is configured.
 */
import { deriveToolAnnotations, toolsForScopes } from "./registry";
import { executeTool, type ExecuteContext } from "./executor";

const SERVER_NAME = "opc-mcp";
/**
 * Bump whenever the tool catalog changes shape (tools added/removed, or an
 * inputSchema altered). Clients key their cached catalog on this, so leaving it
 * frozen is why schema fixes appeared not to land for connected agents.
 */
const SERVER_VERSION = "0.4.0";
const PROTOCOL_VERSION = "2025-03-26";

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

export async function handleMcpRequest(
  body: unknown,
  ctx: ExecuteContext
): Promise<JsonRpcResponse | null> {
  const req = body as JsonRpcRequest;
  if (!req || req.jsonrpc !== "2.0" || typeof req.method !== "string") {
    return {
      jsonrpc: "2.0",
      id: (req?.id as string | number | null) ?? null,
      error: { code: -32600, message: "Invalid Request" },
    };
  }

  // Notifications (no id) are fire-and-forget per JSON-RPC spec.
  const isNotification = req.id === undefined || req.id === null;
  const id = req.id ?? null;

  try {
    switch (req.method) {
      case "initialize": {
        return {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: {
              // The catalog genuinely does change — tools get added and their
              // schemas corrected. Advertising `false` told clients the list was
              // immutable, so they cached it for the life of the connection and
              // never saw a fix. Anything cached against the old value is
              // invalidated by the SERVER_VERSION bump above.
              tools: { listChanged: true },
              logging: {},
            },
            serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
            instructions:
              "OPC business operations server. Use list_contacts, list_sales_orders, get_profit_and_loss, and the agent task board tools (create_agent_task, list_agent_tasks, claim_agent_task, complete_agent_task) to coordinate work between AI agents. " +
              "Every record you can create, you can also delete (delete_contact, delete_project, delete_payroll_run, …) — always confirm with the user first. " +
              "Trust the inputSchema you were served over any older description of a tool: arguments are validated server-side, and the error names the values a field accepts. " +
              "This list is filtered by the scopes on the caller's token, so a tool being absent means the token does not grant its scope — not that the capability is missing. " +
              "GET /api/mcp/health reports the granted scopes and the visible tool count.",
          },
        };
      }

      case "ping":
        return { jsonrpc: "2.0", id, result: {} };

      case "tools/list": {
        const tools = toolsForScopes(ctx.owner.scopes, ctx.owner.allowedTools).map((t) => ({
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema,
          annotations: deriveToolAnnotations(t),
        }));
        return { jsonrpc: "2.0", id, result: { tools } };
      }

      case "tools/call": {
        const params = req.params ?? {};
        const name = params.name as string | undefined;
        const argsRaw = params.arguments;
        const args = (argsRaw && typeof argsRaw === "object" ? argsRaw : {}) as Record<
          string,
          unknown
        >;

        if (!name) {
          return {
            jsonrpc: "2.0",
            id,
            error: { code: -32602, message: "Missing tool name" },
          };
        }

        const result = await executeTool(name, args, ctx);
        if (!result.ok) {
          return {
            jsonrpc: "2.0",
            id,
            result: {
              isError: true,
              content: [
                {
                  type: "text",
                  text: result.error ?? "Tool call failed",
                },
              ],
            },
          };
        }

        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text:
                  typeof result.data === "string"
                    ? result.data
                    : JSON.stringify(result.data, null, 2),
              },
            ],
          },
        };
      }

      case "resources/list":
        return { jsonrpc: "2.0", id, result: { resources: [] } };

      case "prompts/list":
        return { jsonrpc: "2.0", id, result: { prompts: [] } };

      default:
        if (req.method.startsWith("notifications/")) {
          return isNotification ? null : { jsonrpc: "2.0", id, result: {} };
        }
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Method not found: ${req.method}` },
        };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (isNotification) return null;
    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32603, message: `Internal error: ${message}` },
    };
  }
}
