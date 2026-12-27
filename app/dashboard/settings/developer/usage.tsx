"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/hooks/useLocale";
import { formatDateTime } from "@/lib/format/date";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  ShieldOff,
  XCircle,
} from "lucide-react";

interface ToolCall {
  id: string;
  token_id: string | null;
  agent_kind: string | null;
  tool_name: string;
  status: "ok" | "denied" | "error";
  error_message: string | null;
  duration_ms: number | null;
  arguments: unknown;
  created_at: string;
}

interface UsageSummary {
  total_7d: number;
  total_24h: number;
  ok_7d: number;
  error_7d: number;
  denied_7d: number;
  avg_duration_ms: number;
  top_tools: { name: string; count: number }[];
  by_agent: { name: string; count: number }[];
}

const STATUS_META: Record<
  ToolCall["status"],
  { label: string; icon: typeof CheckCircle2; cls: string }
> = {
  ok: { label: "ok", icon: CheckCircle2, cls: "text-emerald-600 bg-emerald-50" },
  denied: { label: "denied", icon: ShieldOff, cls: "text-amber-700 bg-amber-50" },
  error: { label: "error", icon: XCircle, cls: "text-red-700 bg-red-50" },
};

export function UsageTab() {
  const locale = useLocale();
  const [loading, setLoading] = useState(true);
  const [calls, setCalls] = useState<ToolCall[]>([]);
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<"all" | ToolCall["status"]>("all");

  async function load() {
    setRefreshing(true);
    try {
      const res = await fetch("/api/mcp/usage?limit=100");
      if (!res.ok) return;
      const json = await res.json();
      setCalls(json.data ?? []);
      setSummary(json.summary ?? null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(
    () => (filter === "all" ? calls : calls.filter((c) => c.status === filter)),
    [calls, filter]
  );

  const successRate = useMemo(() => {
    if (!summary || summary.total_7d === 0) return null;
    return Math.round((summary.ok_7d / summary.total_7d) * 1000) / 10;
  }, [summary]);

  return (
    <div className="space-y-6">
      <Card className="border-indigo-200 bg-indigo-50 rounded-2xl">
        <CardContent className="p-4 text-sm text-indigo-900">
          <p className="flex items-center gap-2 font-semibold">
            <Activity className="h-4 w-4" />
            MCP tool call activity
          </p>
          <p className="text-xs text-indigo-800 mt-1">
            Every call from Claude / Codex / Cursor (or any other MCP client) is logged here. Use this to spot
            misbehaving agents, denied calls (missing scope), and slow tools.
          </p>
          <p className="text-[11px] text-indigo-700/80 mt-2">
            Retention: tool calls are kept for 90 days; completed agent tasks are kept for 180 days. Older rows are pruned nightly.
          </p>
        </CardContent>
      </Card>

      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <SummaryCard label="Last 24h" value={summary?.total_24h ?? 0} loading={loading} />
        <SummaryCard label="Last 7d" value={summary?.total_7d ?? 0} loading={loading} />
        <SummaryCard
          label="Success rate"
          value={successRate === null ? "—" : `${successRate}%`}
          loading={loading}
        />
        <SummaryCard
          label="Avg latency"
          value={summary ? `${summary.avg_duration_ms} ms` : "—"}
          loading={loading}
        />
      </div>

      {/* Top tools + agents */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Card className="border-slate-200 rounded-2xl">
          <CardHeader className="pb-2 px-5 pt-4">
            <CardTitle className="text-sm">Top tools (7d)</CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            {loading ? (
              <p className="text-xs text-slate-400 py-2">Loading…</p>
            ) : summary?.top_tools.length ? (
              <ul className="space-y-1.5">
                {summary.top_tools.map((t) => (
                  <li key={t.name} className="flex items-center justify-between text-xs">
                    <code className="font-mono text-slate-700">{t.name}</code>
                    <Badge className="bg-slate-100 text-slate-700 border-slate-200">{t.count}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-400 py-2">No calls yet.</p>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200 rounded-2xl">
          <CardHeader className="pb-2 px-5 pt-4">
            <CardTitle className="text-sm">Calls by agent (7d)</CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            {loading ? (
              <p className="text-xs text-slate-400 py-2">Loading…</p>
            ) : summary?.by_agent.length ? (
              <ul className="space-y-1.5">
                {summary.by_agent.map((a) => (
                  <li key={a.name} className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{a.name}</span>
                    <Badge className="bg-slate-100 text-slate-700 border-slate-200">{a.count}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-400 py-2">No calls yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Activity feed */}
      <Card className="border-slate-200 rounded-2xl">
        <CardHeader className="pb-2 px-5 pt-4 flex flex-row items-center gap-2 space-y-0">
          <CardTitle className="text-sm flex-1">Recent calls</CardTitle>
          <div className="flex items-center gap-1">
            {(["all", "ok", "error", "denied"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setFilter(s)}
                className={`text-xs px-2 py-1 rounded-md ${
                  filter === s
                    ? "bg-indigo-100 text-indigo-700 font-medium"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {s}
              </button>
            ))}
            <Button
              size="sm"
              variant="ghost"
              onClick={load}
              disabled={refreshing}
              className="ml-1 h-7 w-7 p-0"
              title="Refresh"
            >
              {refreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="px-2 pb-4">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-slate-500 py-6 px-4">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading…
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-slate-400">
              <AlertTriangle className="h-5 w-5 inline-block opacity-50 mr-1" /> No calls in this view.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {filtered.map((c) => {
                const meta = STATUS_META[c.status];
                const Icon = meta.icon;
                return (
                  <li key={c.id} className="px-4 py-3 flex items-start gap-3 hover:bg-slate-50">
                    <div className={`p-1.5 rounded-lg ${meta.cls}`}>
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <code className="text-sm font-mono text-slate-800">{c.tool_name}</code>
                        {c.agent_kind && (
                          <Badge className="bg-slate-100 text-slate-600 border-slate-200 text-[10px]">
                            {c.agent_kind}
                          </Badge>
                        )}
                        <span className="text-[11px] text-slate-400">
                          {formatDateTime(c.created_at, { locale })}
                        </span>
                        {c.duration_ms !== null && (
                          <span className="text-[11px] text-slate-400 inline-flex items-center gap-0.5">
                            <Clock className="h-3 w-3" />
                            {c.duration_ms}ms
                          </span>
                        )}
                      </div>
                      {c.error_message && (
                        <p className="text-xs text-red-600 mt-1 truncate">{c.error_message}</p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  loading,
}: {
  label: string;
  value: number | string;
  loading: boolean;
}) {
  return (
    <Card className="border-slate-200 rounded-2xl">
      <CardContent className="px-4 py-3">
        <p className="text-[11px] uppercase tracking-wide text-slate-500">{label}</p>
        {loading ? (
          <Loader2 className="h-5 w-5 animate-spin text-slate-300 mt-1" />
        ) : (
          <p className="text-xl font-semibold text-slate-900 mt-0.5">{value}</p>
        )}
      </CardContent>
    </Card>
  );
}
