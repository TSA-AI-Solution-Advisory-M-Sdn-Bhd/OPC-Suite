"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Bot,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Plug,
  Plus,
  Shield,
  Sparkles,
  Terminal,
  Trash2,
  XCircle,
  Zap,
} from "lucide-react";

/* ───────────────────────── Types ───────────────────────── */

interface ApiToken {
  id: string;
  name: string;
  token_prefix: string;
  scopes: string[];
  agent_kind: string | null;
  description: string | null;
  last_used_at: string | null;
  expires_at: string | null;
  revoked: boolean;
  created_at: string;
}

type AgentKind =
  | "claude"
  | "claude-code"
  | "codex-desktop"
  | "codex"
  | "gemini"
  | "hermes"
  | "openclaw"
  | "openhuman"
  | "deepseek"
  | "custom";

interface AgentPreset {
  id: AgentKind;
  label: string;
  description: string;
  transport: "remote" | "stdio";
  configFile: string;
  configSnippet: (args: { baseUrl: string; token: string }) => string;
}

/* ───────────────────── Agent presets ───────────────────── */

const AGENT_PRESETS: AgentPreset[] = [
  {
    id: "claude",
    label: "Claude Desktop",
    description:
      "Claude Desktop supports OAuth 2.1 natively — paste the URL-only config below, then Claude pops a browser consent screen on first use. The token below is only needed for advanced/PAT-based fallback.",
    transport: "remote",
    configFile: "Claude → Settings → Developer → Edit Config",
    configSnippet: ({ baseUrl }) =>
      JSON.stringify(
        {
          mcpServers: {
            opc: {
              type: "http",
              url: `${baseUrl}/api/mcp`,
            },
          },
        },
        null,
        2
      ),
  },
  {
    id: "claude-code",
    label: "Claude Code (CLI)",
    description: "Adds OPC as an MCP server in Claude Code project config. Token shown is for the advanced --header path; OAuth flow is preferred when available.",
    transport: "remote",
    configFile: "claude mcp add (or .claude/.mcp.json)",
    configSnippet: ({ baseUrl, token }) =>
      `claude mcp add --transport http opc ${baseUrl}/api/mcp \\\n  --header "Authorization: Bearer ${token}"`,
  },
  {
    id: "codex-desktop",
    label: "Codex Desktop",
    description:
      "Codex Desktop triggers OAuth automatically on first OPC tool call — no token needed. Paste the URL-only config below; your browser will pop the OPC consent screen the first time the agent uses an OPC tool.",
    transport: "remote",
    configFile: "Codex → Settings → MCP Servers → Edit config",
    configSnippet: ({ baseUrl }) =>
      JSON.stringify(
        {
          mcpServers: {
            opc: {
              type: "http",
              url: `${baseUrl}/api/mcp`,
            },
          },
        },
        null,
        2
      ),
  },
  {
    id: "codex",
    label: "Codex CLI",
    description:
      "Recommended path: install OPC from the Codex Plugin Marketplace (` codex plugin install opc `), then run ` codex mcp login opc ` for one-click OAuth — no token needed. The PAT-based stdio bridge below is an advanced fallback for older Codex builds (< 0.45) or CI environments.",
    transport: "remote",
    configFile: "Codex Marketplace (recommended) or ~/.codex/config.toml (advanced)",
    configSnippet: ({ baseUrl, token }) =>
      `# ✨ Recommended (one-click OAuth, no token):
codex plugin install opc
codex mcp login opc

# ⚙️  Advanced fallback (PAT + local stdio bridge) — paste into ~/.codex/config.toml:
[mcp_servers.opc]
command = "npx"
args = ["-y", "@tsa-ai/opc-mcp-server"]
env = { OPC_BASE_URL = "${baseUrl}", OPC_API_TOKEN = "${token}", OPC_AGENT_KIND = "codex" }`,
  },
  {
    id: "gemini",
    label: "Gemini CLI",
    description: "Google's Gemini CLI MCP integration — add OPC under mcpServers in settings.json.",
    transport: "remote",
    configFile: "~/.gemini/settings.json",
    configSnippet: ({ baseUrl, token }) =>
      JSON.stringify(
        {
          mcpServers: {
            opc: {
              httpUrl: `${baseUrl}/api/mcp`,
              headers: { Authorization: `Bearer ${token}` },
            },
          },
        },
        null,
        2
      ),
  },
  {
    id: "deepseek",
    label: "DeepSeek Harness",
    description:
      "DeepSeek's agent harness with MCP stdio support. Runs the OPC bridge package locally to reach the hosted endpoint.",
    transport: "stdio",
    configFile: "DeepSeek Harness \u2192 MCP Servers",
    configSnippet: ({ baseUrl, token }) =>
      JSON.stringify(
        {
          mcpServers: {
            opc: {
              command: "npx",
              args: ["-y", "@tsa-ai/opc-mcp-server"],
              env: {
                OPC_BASE_URL: baseUrl,
                OPC_API_TOKEN: token,
                OPC_AGENT_KIND: "deepseek",
              },
            },
          },
        },
        null,
        2
      ),
  },

  {
    id: "hermes",
    label: "Hermes (LM Studio)",
    description:
      "Local LLM runner with native MCP stdio support. Uses the OPC bridge package to talk to the hosted endpoint.",
    transport: "stdio",
    configFile: "LM Studio → Settings → MCP Servers",
    configSnippet: ({ baseUrl, token }) =>
      JSON.stringify(
        {
          mcpServers: {
            opc: {
              command: "npx",
              args: ["-y", "@tsa-ai/opc-mcp-server"],
              env: {
                OPC_BASE_URL: baseUrl,
                OPC_API_TOKEN: token,
                OPC_AGENT_KIND: "hermes",
              },
            },
          },
        },
        null,
        2
      ),
  },
  {
    id: "openclaw",
    label: "openclaw",
    description:
      "Open-source Claude-compatible agent. Uses the same Streamable HTTP transport as Claude Desktop.",
    transport: "remote",
    configFile: "openclaw → Settings → MCP Connectors",
    configSnippet: ({ baseUrl, token }) =>
      JSON.stringify(
        {
          mcpServers: {
            opc: {
              type: "http",
              url: `${baseUrl}/api/mcp`,
              headers: { Authorization: `Bearer ${token}` },
            },
          },
        },
        null,
        2
      ),
  },
  {
    id: "openhuman",
    label: "openHuman",
    description:
      "Standard MCP HTTP transport — paste this into openHuman's MCP server settings.",
    transport: "remote",
    configFile: "openHuman → Settings → MCP Servers",
    configSnippet: ({ baseUrl, token }) =>
      JSON.stringify(
        {
          mcpServers: {
            opc: {
              type: "http",
              url: `${baseUrl}/api/mcp`,
              headers: { Authorization: `Bearer ${token}` },
            },
          },
        },
        null,
        2
      ),
  },
  {
    id: "custom",
    label: "Custom / Other",
    description: "Any MCP-compatible client. Use the raw endpoint URL + Bearer token.",
    transport: "remote",
    configFile: "Your client's MCP config",
    configSnippet: ({ baseUrl, token }) =>
      `Endpoint:        ${baseUrl}/api/mcp
Transport:       Streamable HTTP (POST JSON-RPC)
Authorization:   Bearer ${token}`,
  },
];

/* ───────────────────── Scope presets ───────────────────── */

interface ScopeGroup {
  id: string;
  label: string;
  scopes: string[];
  hint: string;
  /**
   * Module keys in `user_profiles.module_settings` that this scope covers. A
   * scope can span several modules — `claims.*` serves both Returns and
   * Expense Claims, which are separate toggles over one `claims` table — so
   * the group only counts as hidden when every backing module is off.
   * Undefined means the scope is platform-wide and never module-gated.
   */
  moduleKeys?: string[];
}

/**
 * Every MCP scope group the platform supports.
 *
 * All of them are offered, whatever the user has switched off in
 * /dashboard/settings/modules. That toggle governs which pages appear in the
 * dashboard — `requireModule` guards page components only, and no API route
 * consults it — so a scope for a hidden module still grants working tools.
 * Filtering them out here meant a user could not grant, say, purchases or
 * inventory access without first re-enabling a module they had deliberately
 * hidden from their own sidebar, and the tools then looked as though they did
 * not exist.
 */
const ALL_SCOPE_GROUPS: ScopeGroup[] = [
  { id: "contacts",    moduleKeys: ["contacts"],       label: "Contacts (CRM)",   scopes: ["contacts.read", "contacts.write"],       hint: "Read & create contacts, leads, customers" },
  { id: "leads",       moduleKeys: ["contacts"],       label: "Leads",             scopes: ["leads.read", "leads.write"],             hint: "Lead capture, scoring, qualification" },
  { id: "products",    moduleKeys: ["products"],       label: "Products",          scopes: ["products.read", "products.write"],       hint: "Product catalog (SKUs, pricing)" },
  { id: "inventory",   moduleKeys: ["inventory"],      label: "Inventory",         scopes: ["inventory.read", "inventory.write"],     hint: "Stock levels, adjustments, movements" },
  { id: "sales",       moduleKeys: ["sales_orders"],   label: "Sales orders",      scopes: ["sales.read", "sales.write"],             hint: "Create & manage sales orders" },
  { id: "deals",       moduleKeys: ["deals"],          label: "Deals (Pipeline)",  scopes: ["deals.read", "deals.write"],             hint: "Pipeline opportunities by stage" },
  { id: "quotations",  moduleKeys: ["quotations"],     label: "Quotations",        scopes: ["quotations.read", "quotations.write"],   hint: "Generate & convert quotes" },
  { id: "purchases",   moduleKeys: ["purchases"],      label: "Purchases",         scopes: ["purchases.read", "purchases.write"],     hint: "Purchase orders, receiving" },
  { id: "suppliers",   moduleKeys: ["suppliers"],      label: "Suppliers",         scopes: ["suppliers.read", "suppliers.write"],     hint: "Vendor catalogue & payment terms" },
  { id: "accounting",  moduleKeys: ["accounting"],     label: "Accounting",        scopes: ["accounting.read", "accounting.write"],   hint: "P&L, balance sheet, journals, AR/AP" },
  { id: "tax",         moduleKeys: ["tax_compliance"], label: "Tax Compliance",    scopes: ["tax.read", "tax.write"],                 hint: "e-Invoice, SST/GST/VAT submission" },
  { id: "hrm",         moduleKeys: ["hrm"],            label: "HRM",               scopes: ["hrm.read", "hrm.write"],                 hint: "Employees, departments, leave, attendance" },
  { id: "payroll",     moduleKeys: ["payroll"],        label: "Payroll",           scopes: ["payroll.read", "payroll.write"],         hint: "Payroll runs & line items" },
  { id: "projects",    moduleKeys: ["projects"],       label: "Projects",          scopes: ["projects.read", "projects.write"],       hint: "Tasks, milestones, costing, time entries" },
  { id: "documents",   moduleKeys: ["documents"],      label: "Documents",         scopes: ["documents.read", "documents.write"],     hint: "Upload, list, download files" },
  // Returns and Expense Claims are two dashboard modules over one `claims`
  // table, told apart by claim_type. They share a single scope, so granting it
  // covers both — and the group is only "hidden" when both modules are off.
  // Returns and expense claims share the `claims` table but are separate
  // modules with separate scopes, so an agent can be given one without the
  // other. The routes enforce the split against each claim's claim_type.
  { id: "returns",     moduleKeys: ["return_goods"],   label: "Returns",           scopes: ["returns.read", "returns.write"],         hint: "Customer & supplier returns, settlement workflow" },
  { id: "expenses",    moduleKeys: ["expense_claims"], label: "Expense Claims",    scopes: ["expenses.read", "expenses.write"],       hint: "Employee reimbursements, receipts, payroll payout" },
  { id: "activities",  moduleKeys: ["activities"],     label: "Activities",        scopes: ["activities.read", "activities.write"],   hint: "Tasks, calls, meetings" },
  { id: "notes",       moduleKeys: ["notes"],          label: "Notes",             scopes: ["notes.read", "notes.write"],             hint: "Free-form notes on contacts/deals" },
  { id: "calendar",    moduleKeys: ["calendar"],       label: "Calendar",          scopes: ["calendar.read", "calendar.write"],       hint: "Events & user calendars" },
  // Platform-wide scopes (no module gate — always shown)
  { id: "agent-tasks", label: "Agent task board (cowork)", scopes: ["agent-tasks.read", "agent-tasks.write"],                       hint: "Required for multi-agent collaboration" },
];

const DEFAULT_ENABLED_GROUPS = new Set(["contacts", "products", "agent-tasks"]);

/** Defaults used when /api/settings/modules returns nothing (new accounts). */
const DEFAULT_MODULE_SETTINGS: Record<string, boolean> = {
  contacts: true, products: true, inventory: true, sales_orders: true, sales_pipeline: true,
  purchases: true, suppliers: true, accounting: true, tax_compliance: true,
  hrm: true, payroll: true,
  return_goods: true, expense_claims: true, documents: true,
  deals: true, activities: true, notes: true, service_planning: false, calendar: true,
  projects: true, quotations: true,
};

/* ───────────────────── Component ───────────────────── */

export function AiConnectionsTab() {
  const [baseUrl, setBaseUrl] = useState("https://yourdomain.com");
  const [tokens, setTokens] = useState<ApiToken[]>([]);
  const [loading, setLoading] = useState(true);

  // wizard state
  const [agent, setAgent] = useState<AgentKind>("claude");
  const [tokenName, setTokenName] = useState("");
  const [enabledGroups, setEnabledGroups] = useState<Set<string>>(new Set(DEFAULT_ENABLED_GROUPS));
  const [generating, setGenerating] = useState(false);
  const [newToken, setNewToken] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  // user's per-module enable state — drives which scope groups appear
  const [moduleSettings, setModuleSettings] =
    useState<Record<string, boolean>>(DEFAULT_MODULE_SETTINGS);

  // health check
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    toolCount?: number;
    email?: string | null;
  } | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") setBaseUrl(window.location.origin);
    loadTokens();
    loadModuleSettings();
  }, []);

  async function loadTokens() {
    setLoading(true);
    try {
      const res = await fetch("/api/settings/api-tokens");
      if (res.ok) setTokens(await res.json());
    } finally {
      setLoading(false);
    }
  }

  async function loadModuleSettings() {
    try {
      const res = await fetch("/api/settings/modules");
      if (res.ok) {
        const data = await res.json();
        if (data?.module_settings && typeof data.module_settings === "object") {
          setModuleSettings({ ...DEFAULT_MODULE_SETTINGS, ...data.module_settings });
        }
      }
    } catch {
      /* fall back to defaults */
    }
  }

  const mcpTokens = useMemo(
    () => tokens.filter((t) => !t.revoked && t.agent_kind !== null),
    [tokens]
  );

  const preset = AGENT_PRESETS.find((p) => p.id === agent)!;

  /**
   * Every scope group is selectable. `hiddenInDashboard` only drives a hint on
   * the card — the module toggle hides dashboard pages, it does not restrict
   * the API, so withholding the scope here would be misleading.
   */
  const visibleScopeGroups = useMemo(
    () =>
      ALL_SCOPE_GROUPS.map((g) => ({
        ...g,
        // Only flag it when every module behind the scope is switched off —
        // Expense Claims being on is enough for the claims scope to be useful.
        hiddenInDashboard: Boolean(
          g.moduleKeys?.length &&
            g.moduleKeys.every((k) => moduleSettings[k] === false)
        ),
      })),
    [moduleSettings]
  );

  const hiddenModuleCount = visibleScopeGroups.filter((g) => g.hiddenInDashboard).length;

  const scopes = useMemo(() => {
    const out: string[] = [];
    for (const g of visibleScopeGroups) {
      if (enabledGroups.has(g.id)) out.push(...g.scopes);
    }
    return Array.from(new Set(out));
  }, [enabledGroups, visibleScopeGroups]);

  function toggleGroup(id: string) {
    setEnabledGroups((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAllGroups() {
    setEnabledGroups(new Set(visibleScopeGroups.map((g) => g.id)));
  }

  function clearAllGroups() {
    setEnabledGroups(new Set());
  }

  async function handleGenerate() {
    if (!tokenName.trim()) return;
    setGenerating(true);
    setNewToken(null);
    setTestResult(null);
    try {
      const agentKindForToken = agent === "claude-code" ? "claude" : agent;
      // Note: codex-desktop / continue / zed / gemini / chatgpt go through as-is so
      // /dashboard/settings/developer (usage tab) can attribute calls correctly.
      const res = await fetch("/api/settings/api-tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: tokenName.trim(),
          agent_kind: agentKindForToken,
          scopes,
          description: `Generated via AI Connections wizard for ${preset.label}`,
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "Failed");
      const data = await res.json();
      setNewToken(data.token);
      loadTokens();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to generate token");
    } finally {
      setGenerating(false);
    }
  }

  async function handleRevoke(id: string) {
    if (!confirm("Revoke this connection? Affected AI tools will stop working immediately.")) return;
    await fetch(`/api/settings/api-tokens/${id}`, { method: "DELETE" });
    loadTokens();
  }

  async function handleTest() {
    if (!newToken) return;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/mcp/health", {
        headers: { Authorization: `Bearer ${newToken}` },
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setTestResult({
          ok: true,
          message: "Connection healthy",
          toolCount: data.tool_count,
          email: data.user?.email ?? null,
        });
      } else {
        setTestResult({ ok: false, message: data.error ?? `HTTP ${res.status}` });
      }
    } catch (err) {
      setTestResult({ ok: false, message: err instanceof Error ? err.message : "Network error" });
    } finally {
      setTesting(false);
    }
  }

  function copyText(text: string, kind: string) {
    navigator.clipboard.writeText(text);
    setCopied(kind);
    setTimeout(() => setCopied(null), 1500);
  }

  const configSnippet = preset.configSnippet({
    baseUrl,
    token: newToken ?? "opc_pat_YOUR_TOKEN",
  });

  return (
    <div className="space-y-6">
      {/* Intro */}
      <Card className="border-indigo-200 bg-indigo-50 rounded-2xl">
        <CardContent className="p-4 text-sm text-indigo-900 space-y-2">
          <p className="flex items-center gap-2 font-semibold">
            <Sparkles className="h-4 w-4" />
            Hook your OPC workspace into Codex, Claude &amp; ChatGPT — one-click OAuth
          </p>
          <p className="text-xs text-indigo-800">
            For modern MCP clients (Codex CLI/Desktop, Claude Desktop, ChatGPT Desktop), use the OAuth-first
            quick-install below — no token copy-paste, just click Approve in your browser. The token wizard
            further down is for <strong>REST API direct calls</strong>, CI/CD scripts, and advanced PAT-based
            MCP fallbacks.
          </p>
        </CardContent>
      </Card>

      {/* Quick install showcase */}
      <QuickInstallShowcase
        baseUrl={baseUrl}
        onPick={(kind) => setAgent(kind)}
        copied={copied}
        onCopy={(text, kind) => copyText(text, kind)}
      />


      {/* Existing connections */}
      <Card className="border-slate-200 rounded-2xl">
        <CardHeader className="pb-3 px-5 pt-5">
          <CardTitle className="text-base flex items-center gap-2">
            <Plug className="h-4 w-4 text-slate-600" />
            Active connections
            <Badge className="bg-slate-100 text-slate-700 border-slate-200 text-xs ml-auto">
              {mcpTokens.length}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          {loading ? (
            <div className="text-sm text-slate-500 flex items-center gap-2 py-3">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading…
            </div>
          ) : mcpTokens.length === 0 ? (
            <p className="text-sm text-slate-400 py-3">No AI connections yet. Create one below.</p>
          ) : (
            <div className="space-y-2">
              {mcpTokens.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Bot className="h-4 w-4 text-slate-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 truncate">{t.name}</p>
                      <p className="text-xs text-slate-400 font-mono">
                        {t.agent_kind ?? "custom"} · {t.token_prefix}… · {t.scopes.length} scope
                        {t.scopes.length === 1 ? "" : "s"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {t.last_used_at && (
                      <span className="text-xs text-slate-400 hidden sm:block">
                        Last used {new Date(t.last_used_at).toLocaleDateString()}
                      </span>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-red-500 hover:text-red-700 hover:bg-red-50"
                      onClick={() => handleRevoke(t.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Wizard */}
      <Card className="border-2 border-indigo-200 rounded-2xl">
        <CardHeader className="pb-3 px-5 pt-5">
          <CardTitle className="text-base flex items-center gap-2">
            <Plus className="h-4 w-4 text-indigo-600" />
            New AI connection
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5 space-y-6">
          {/* Step 1: choose agent */}
          <section className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Step 1 — Choose your AI tool
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {AGENT_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setAgent(p.id)}
                  className={`text-left rounded-xl border-2 px-3 py-2.5 transition-colors ${
                    agent === p.id
                      ? "border-indigo-500 bg-indigo-50"
                      : "border-slate-200 hover:border-slate-300 bg-white"
                  }`}
                >
                  <p className="text-sm font-medium text-slate-800">{p.label}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {p.transport === "remote" ? "Remote HTTP" : "Local stdio bridge"}
                  </p>
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500">{preset.description}</p>
          </section>

          {/* Step 2: name + scopes */}
          <section className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Step 2 — Name &amp; permissions
            </p>
            <div className="space-y-2">
              <Label className="text-xs">Connection name</Label>
              <Input
                placeholder={`e.g. ${preset.label} on my laptop`}
                value={tokenName}
                onChange={(e) => setTokenName(e.target.value)}
              />
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-[11px] text-slate-500">
                Showing all <strong>{visibleScopeGroups.length}</strong> modules.
                {hiddenModuleCount > 0 && (
                  <>
                    {" "}
                    <strong>{hiddenModuleCount}</strong>{" "}
                    {hiddenModuleCount === 1 ? "is" : "are"} hidden from your sidebar in{" "}
                    <a href="/dashboard/settings/modules" className="text-indigo-600 hover:underline">
                      /settings/modules
                    </a>
                    , but the API works regardless — grant them if your agent needs them.
                  </>
                )}
              </p>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-xs h-7 px-2 text-emerald-700 hover:bg-emerald-50"
                  onClick={selectAllGroups}
                >
                  Select all
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-xs h-7 px-2 text-slate-500 hover:bg-slate-100"
                  onClick={clearAllGroups}
                >
                  Clear
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {visibleScopeGroups.map((g) => {
                const on = enabledGroups.has(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => toggleGroup(g.id)}
                    className={`text-left rounded-xl border-2 px-3 py-2.5 flex items-start gap-2 transition-colors ${
                      on ? "border-emerald-400 bg-emerald-50" : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className={`mt-0.5 h-4 w-4 rounded border flex items-center justify-center shrink-0 ${on ? "bg-emerald-500 border-emerald-500" : "border-slate-300"}`}>
                      {on && <Check className="h-3 w-3 text-white" />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800">
                        {g.label}
                        {g.hiddenInDashboard && (
                          <span
                            className="ml-1.5 align-middle text-[10px] font-normal text-amber-700 bg-amber-50 border border-amber-200 rounded px-1 py-px"
                            title="This module is switched off in /settings/modules, so it has no dashboard pages. The API and its MCP tools still work if you grant the scope."
                          >
                            not in sidebar
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500">{g.hint}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Step 3: generate */}
          <section className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Step 3 — Generate token
            </p>
            <Button
              onClick={handleGenerate}
              disabled={generating || !tokenName.trim() || scopes.length === 0}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : "Generate connection"}
            </Button>

            {newToken && (
              <div className="rounded-xl border-2 border-emerald-300 bg-emerald-50 p-4 space-y-3">
                <p className="text-sm font-semibold text-emerald-900 flex items-center gap-1.5">
                  <Shield className="h-4 w-4" /> Token created — copy it now, it won&apos;t be shown again
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 bg-white border border-emerald-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 truncate">
                    {newToken}
                  </code>
                  <Button
                    size="sm"
                    onClick={() => copyText(newToken, "token")}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                  >
                    {copied === "token" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  </Button>
                </div>
              </div>
            )}
          </section>

          {/* Step 4: config snippet (always shown) */}
          <section className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Step 4 — Paste this config into {preset.label}
            </p>
            <p className="text-xs text-slate-500">Add to: <code className="bg-slate-100 px-1.5 py-0.5 rounded">{preset.configFile}</code></p>
            <div className="relative">
              <pre className="bg-slate-900 text-amber-200 text-xs rounded-xl p-4 overflow-x-auto pr-12 leading-relaxed">
                <code>{configSnippet}</code>
              </pre>
              <button
                onClick={() => copyText(configSnippet, "config")}
                className="absolute top-2 right-2 p-1.5 rounded-md bg-slate-700 hover:bg-slate-600 text-slate-200"
              >
                {copied === "config" ? <Check className="h-3.5 w-3.5 text-green-400" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
            {!newToken && (
              <p className="text-[11px] text-slate-400">
                Tip: generate a token above and the snippet will be filled in automatically.
              </p>
            )}
          </section>

          {/* Step 5: test connection */}
          {newToken && (
            <section className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Step 5 — Verify
              </p>
              <Button
                variant="outline"
                onClick={handleTest}
                disabled={testing}
                className="border-indigo-300 text-indigo-700 hover:bg-indigo-50"
              >
                {testing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Test connection
              </Button>

              {testResult && (
                <div
                  className={`rounded-xl border px-4 py-3 flex items-start gap-2 ${
                    testResult.ok
                      ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                      : "border-red-300 bg-red-50 text-red-900"
                  }`}
                >
                  {testResult.ok ? (
                    <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
                  ) : (
                    <XCircle className="h-4 w-4 mt-0.5 shrink-0" />
                  )}
                  <div className="text-sm">
                    <p className="font-medium">{testResult.message}</p>
                    {testResult.ok && (
                      <p className="text-xs mt-0.5 opacity-80">
                        Authenticated as <strong>{testResult.email}</strong> · {testResult.toolCount} tools exposed.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/* ─────────────── Quick Install Showcase ─────────────── */

interface QuickInstallShowcaseProps {
  baseUrl: string;
  onPick: (kind: AgentKind) => void;
  copied: string | null;
  onCopy: (text: string, kind: string) => void;
}

/**
 * Featured install paths shown above the wizard. Each card has a one-line
 * install command users can copy in 2 seconds. We feature the three most
 * common destinations:
 *
 *   1. Codex CLI       → published on Codex Plugin Marketplace as `opc`
 *   2. Codex Desktop   → Settings → MCP Servers → paste config
 *   3. Claude Desktop  → Settings → Developer → Edit Config → paste config
 *
 * Clicking any card jumps the user to the wizard pre-set to that agent so
 * they can pick scopes and generate a fresh token.
 */
function QuickInstallShowcase({ baseUrl, onPick, copied, onCopy }: QuickInstallShowcaseProps) {
  const cliInstallCommand = "codex plugin install opc";
  const cliLoginCommand = "codex mcp login opc";
  const cliManualCommand = "codex plugin install Steveser1989/opc-codex-plugin";

  const desktopConfig = JSON.stringify(
    {
      mcpServers: {
        opc: {
          type: "http",
          url: `${baseUrl}/api/mcp`,
        },
      },
    },
    null,
    2
  );

  return (
    <Card className="border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-orange-50 to-amber-50 rounded-2xl overflow-hidden">
      <CardHeader className="pb-2 px-5 pt-5">
        <CardTitle className="text-base flex items-center gap-2">
          <Zap className="h-4 w-4 text-amber-600" />
          Quick install — Codex CLI &amp; Desktop
          <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-[10px] ml-2">
            One-click OAuth
          </Badge>
        </CardTitle>
        <p className="text-xs text-amber-900/70 mt-1">
          OPC is on the Codex Plugin Marketplace with native OAuth 2.1 — no token copy-paste required.
          Pick your client and follow the 2-command flow:
        </p>
      </CardHeader>
      <CardContent className="px-5 pb-5 space-y-3">
        {/* 1. Codex CLI — marketplace install + OAuth login */}
        <div className="rounded-xl border border-amber-200 bg-white p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-amber-700 shrink-0" />
            <p className="text-sm font-semibold text-slate-900">Codex CLI</p>
            <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] ml-auto">
              Marketplace + OAuth
            </Badge>
          </div>
          <p className="text-xs text-slate-500">
            Install from{" "}
            <a
              href="https://www.codex-marketplace.com/plugins/opc"
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-600 hover:underline inline-flex items-center gap-1"
            >
              Codex Plugin Marketplace
              <ExternalLink className="h-3 w-3" />
            </a>
            , then run{" "}
            <code className="bg-amber-50 border border-amber-200 rounded px-1 text-[11px]">codex mcp login opc</code>{" "}
            — your browser opens our consent page, you click Approve, done.
          </p>
          <div className="space-y-2">
            <div className="relative">
              <pre className="bg-slate-900 text-amber-200 text-xs rounded-lg p-3 overflow-x-auto pr-12">
                <code>{`# 1. Install the plugin\n${cliInstallCommand}\n\n# 2. One-click OAuth (browser opens, click Approve)\n${cliLoginCommand}`}</code>
              </pre>
              <button
                onClick={() => onCopy(`${cliInstallCommand}\n${cliLoginCommand}`, "qi-cli")}
                className="absolute top-2 right-2 p-1.5 rounded-md bg-slate-700 hover:bg-slate-600 text-slate-200"
                aria-label="Copy CLI install + login commands"
              >
                {copied === "qi-cli" ? (
                  <Check className="h-3.5 w-3.5 text-green-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
          <details className="text-[11px] text-slate-500">
            <summary className="cursor-pointer hover:text-slate-700">
              Or install directly from GitHub (skips marketplace)
            </summary>
            <div className="relative mt-2">
              <pre className="bg-slate-100 text-slate-700 text-xs rounded-lg p-2 overflow-x-auto pr-10">
                <code>{cliManualCommand}</code>
              </pre>
              <button
                onClick={() => onCopy(cliManualCommand, "qi-cli-manual")}
                className="absolute top-1.5 right-1.5 p-1 rounded bg-slate-200 hover:bg-slate-300 text-slate-600"
                aria-label="Copy GitHub install command"
              >
                {copied === "qi-cli-manual" ? (
                  <Check className="h-3 w-3 text-emerald-600" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </button>
            </div>
          </details>
          <button
            onClick={() => onPick("codex")}
            className="text-xs text-indigo-600 hover:underline inline-flex items-center gap-1"
          >
            Need a PAT for advanced/CI use? Generate one in the wizard below →
          </button>
        </div>

        {/* 2. Codex Desktop & 3. Claude Desktop — share the same config snippet */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <DesktopCard
            title="Codex Desktop"
            steps="Settings → MCP Servers → Edit config"
            agentKind="codex-desktop"
            config={desktopConfig}
            copyKey="qi-codex-desktop"
            copied={copied}
            onCopy={onCopy}
            onPick={onPick}
          />
          <DesktopCard
            title="Claude Desktop"
            steps="Settings → Developer → Edit Config"
            agentKind="claude"
            config={desktopConfig}
            copyKey="qi-claude-desktop"
            copied={copied}
            onCopy={onCopy}
            onPick={onPick}
          />
        </div>

        <p className="text-[11px] text-slate-500 leading-relaxed">
          Both desktop apps speak Streamable HTTP with native OAuth — paste the URL-only config above and
          they&apos;ll pop a browser consent screen the first time the agent calls an OPC tool. No tokens to manage.
        </p>
      </CardContent>
    </Card>
  );
}

interface DesktopCardProps {
  title: string;
  steps: string;
  agentKind: AgentKind;
  config: string;
  copyKey: string;
  copied: string | null;
  onCopy: (text: string, kind: string) => void;
  onPick: (kind: AgentKind) => void;
}

function DesktopCard({
  title,
  steps,
  agentKind,
  config,
  copyKey,
  copied,
  onCopy,
  onPick,
}: DesktopCardProps) {
  return (
    <div className="rounded-xl border border-amber-200 bg-white p-4 space-y-2">
      <div className="flex items-center gap-2">
        <Bot className="h-4 w-4 text-amber-700 shrink-0" />
        <p className="text-sm font-semibold text-slate-900">{title}</p>
      </div>
      <p className="text-[11px] text-slate-500">{steps}</p>
      <div className="relative">
        <pre className="bg-slate-900 text-amber-200 text-[10px] rounded-lg p-2 overflow-x-auto pr-10 leading-tight max-h-40">
          <code>{config}</code>
        </pre>
        <button
          onClick={() => onCopy(config, copyKey)}
          className="absolute top-1.5 right-1.5 p-1 rounded bg-slate-700 hover:bg-slate-600 text-slate-200"
          aria-label={`Copy ${title} config`}
        >
          {copied === copyKey ? (
            <Check className="h-3 w-3 text-green-400" />
          ) : (
            <Copy className="h-3 w-3" />
          )}
        </button>
      </div>
      <button
        onClick={() => onPick(agentKind)}
        className="text-[11px] text-indigo-600 hover:underline"
      >
        Use {title} preset in wizard ↓
      </button>
    </div>
  );
}

