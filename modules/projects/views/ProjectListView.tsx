"use client";

import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Search, FolderKanban, Loader2 } from "lucide-react";

interface Project {
  id: string;
  project_number: string;
  title: string;
  status: string;
  priority: string;
  progress: number;
  start_date: string | null;
  target_end_date: string | null;
  budget_estimated: number;
  budget_actual: number;
  currency: string;
  contacts: { name: string; company: string } | null;
  sales_orders: { so_number: string } | null;
}

const STATUS_TABS = ["all", "planning", "active", "on_hold", "completed", "cancelled"] as const;

const STATUS_COLORS: Record<string, string> = {
  planning: "bg-blue-100 text-blue-700",
  active: "bg-green-100 text-green-700",
  on_hold: "bg-amber-100 text-amber-700",
  completed: "bg-slate-100 text-slate-600",
  cancelled: "bg-red-100 text-red-600",
};

const PRIORITY_COLORS: Record<string, string> = {
  low: "bg-slate-100 text-slate-600",
  medium: "bg-blue-100 text-blue-700",
  high: "bg-orange-100 text-orange-700",
  critical: "bg-red-100 text-red-700",
};

export function ProjectListView() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<string>("all");
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (status !== "all") params.set("status", status);
    if (search) params.set("q", search);
    const res = await fetch(`/api/projects?${params}`);
    if (!res.ok) { toast.error("Failed to load projects"); setLoading(false); return; }
    setProjects(await res.json());
    setLoading(false);
  }, [status, search]);

  useEffect(() => { load(); }, [load]);

  const active = projects.filter((p) => p.status === "active").length;
  const completed = projects.filter((p) => p.status === "completed").length;
  const totalBudget = projects.reduce((s, p) => s + Number(p.budget_estimated), 0);

  const fmt = (n: number) => new Intl.NumberFormat("en-MY", { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 flex items-center gap-2">
            <FolderKanban className="h-6 w-6 text-indigo-600" /> Projects
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">Manage projects from confirmed sales orders</p>
        </div>
        <Button onClick={() => router.push("/dashboard/projects/new")} className="bg-indigo-600 hover:bg-indigo-700">
          <Plus className="h-4 w-4 mr-1.5" /> New Project
        </Button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total", value: projects.length },
          { label: "Active", value: active },
          { label: "Completed", value: completed },
          { label: "Total Budget", value: `RM ${fmt(totalBudget)}` },
        ].map((kpi) => (
          <Card key={kpi.label} className="rounded-xl">
            <CardContent className="p-4">
              <p className="text-xs text-slate-500">{kpi.label}</p>
              <p className="text-xl font-semibold text-slate-900 mt-0.5">{kpi.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex gap-1 overflow-x-auto">
          {STATUS_TABS.map((t) => (
            <Button key={t} variant={status === t ? "default" : "outline"} size="sm"
              onClick={() => setStatus(t)} className="capitalize whitespace-nowrap text-xs rounded-lg">
              {t === "all" ? "All" : t.replace("_", " ")}
            </Button>
          ))}
        </div>
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input placeholder="Search projects…" value={search} onChange={(e) => setSearch(e.target.value)}
            className="pl-9 rounded-lg" />
        </div>
      </div>

      {/* Project List */}
      {loading ? (
        <div className="flex items-center justify-center py-12 text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading…
        </div>
      ) : projects.length === 0 ? (
        <Card className="rounded-xl">
          <CardContent className="py-12 text-center text-slate-400">
            <FolderKanban className="h-10 w-10 mx-auto mb-3 opacity-40" />
            <p className="font-medium">No projects yet</p>
            <p className="text-sm mt-1">Create your first project to get started</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {projects.map((p) => (
            <Link key={p.id} href={`/dashboard/projects/${p.id}`}>
              <Card className="rounded-xl hover:shadow-md transition-shadow cursor-pointer">
                <CardContent className="p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-mono text-slate-400">{p.project_number}</span>
                        <Badge className={`text-[10px] ${STATUS_COLORS[p.status] || "bg-slate-100"}`}>
                          {p.status.replace("_", " ")}
                        </Badge>
                        <Badge className={`text-[10px] ${PRIORITY_COLORS[p.priority] || ""}`}>
                          {p.priority}
                        </Badge>
                      </div>
                      <p className="font-medium text-slate-900 mt-1 truncate">{p.title}</p>
                      <div className="flex items-center gap-3 mt-1 text-xs text-slate-500">
                        {p.contacts?.name && <span>{p.contacts.name}</span>}
                        {p.sales_orders?.so_number && <span>SO: {p.sales_orders.so_number}</span>}
                        {p.target_end_date && <span>Due: {p.target_end_date}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      {/* Progress bar */}
                      <div className="w-24">
                        <div className="flex justify-between text-[10px] text-slate-500 mb-0.5">
                          <span>Progress</span><span>{p.progress}%</span>
                        </div>
                        <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-indigo-500 rounded-full transition-all"
                            style={{ width: `${p.progress}%` }} />
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-slate-500">Budget</p>
                        <p className="text-sm font-semibold text-slate-800">RM {fmt(Number(p.budget_estimated))}</p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
