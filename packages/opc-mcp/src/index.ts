#!/usr/bin/env node
/**
 * @tsa-ai/opc-mcp-server — stdio bridge to your OPC instance's MCP endpoint.
 *
 * Why a bridge?
 *   - Codex CLI, Claude Code, and a few other clients only accept stdio MCP
 *     servers locally, not remote URLs.
 *   - This process speaks the MCP protocol over stdio and forwards every
 *     request to the user's OPC Streamable HTTP MCP endpoint, which already
 *     implements the full server.
 *
 * Configuration (via env):
 *   OPC_BASE_URL   — e.g. https://app.your-opc.com   (required)
 *   OPC_API_TOKEN  — opc_pat_…                       (required)
 *   OPC_AGENT_KIND — "codex" | "claude" | "cursor"   (optional, default "stdio")
 *
 * Usage in a client's mcp config:
 *   {
 *     "command": "npx",
 *     "args": ["-y", "@tsa-ai/opc-mcp-server"],
 *     "env": { "OPC_BASE_URL": "…", "OPC_API_TOKEN": "…" }
 *   }
 */

import { createInterface } from "node:readline";
import { readFileSync } from "node:fs";

// Single source of truth is the package's own package.json: the previous
// hard-coded literal drifted (0.3.2 shipped while the User-Agent still said
// 0.3.0), and dist/index.js sits one level below the package root.
const PKG_VERSION = (() => {
  try {
    const pkg = JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8")
    ) as { version?: unknown };
    return typeof pkg.version === "string" ? pkg.version : "0.0.0";
  } catch {
    return "0.0.0";
  }
})();
const BASE_URL = (process.env.OPC_BASE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.OPC_API_TOKEN ?? "";
const AGENT_KIND = process.env.OPC_AGENT_KIND ?? "stdio";

if (!BASE_URL || !TOKEN) {
  process.stderr.write(
    "[opc-mcp] OPC_BASE_URL and OPC_API_TOKEN are required.\n" +
      "  OPC_BASE_URL  — your OPC instance, e.g. http://localhost:3000\n" +
      "  OPC_API_TOKEN — personal access token from /dashboard/settings/developer\n"
  );
  process.exit(2);
}

let authWarned = false;

interface JsonRpcMessage {
  jsonrpc: "2.0";
  id?: string | number | null;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: unknown;
}

async function forward(message: JsonRpcMessage): Promise<JsonRpcMessage | null> {
  try {
    const res = await fetch(`${BASE_URL}/api/mcp`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Content-Type": "application/json",
        "User-Agent": `@tsa-ai/opc-mcp-server/${PKG_VERSION} (${AGENT_KIND})`,
      },
      body: JSON.stringify(message),
    });

    if (res.status === 204) return null;

    // Token revoked / invalid — surface a single, prominent stderr message so
    // users see why every tool call started failing, then return a clear
    // JSON-RPC error so the client UI can show it inline.
    if (res.status === 401) {
      if (!authWarned) {
        authWarned = true;
        process.stderr.write(
          `[opc-mcp] Token invalid or revoked. Issue a new PAT at ${BASE_URL}/dashboard/settings/developer\n`
        );
      }
      if (message.id === undefined || message.id === null) return null;
      return {
        jsonrpc: "2.0",
        id: message.id,
        error: { code: -32002, message: "Invalid or revoked OPC API token" },
      };
    }

    const text = await res.text();
    if (!text) return null;
    return JSON.parse(text) as JsonRpcMessage;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (message.id === undefined || message.id === null) return null;
    return {
      jsonrpc: "2.0",
      id: message.id,
      error: { code: -32603, message: `Bridge error: ${msg}` },
    };
  }
}

function send(line: JsonRpcMessage) {
  process.stdout.write(JSON.stringify(line) + "\n");
}

async function main() {
  const rl = createInterface({ input: process.stdin });

  for await (const raw of rl) {
    const line = raw.trim();
    if (!line) continue;

    let parsed: JsonRpcMessage;
    try {
      parsed = JSON.parse(line);
    } catch {
      send({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error" },
      });
      continue;
    }

    const response = await forward(parsed);
    if (response) send(response);
  }
}

main().catch((err) => {
  process.stderr.write(`[opc-mcp] fatal: ${err}\n`);
  process.exit(1);
});
