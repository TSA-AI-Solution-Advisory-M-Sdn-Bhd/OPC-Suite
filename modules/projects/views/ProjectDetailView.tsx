"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import Link from "next/link";
import { ArrowLeft, Loader2, Edit2, Check, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ProjectTasksTab } from "@/modules/projects/components/ProjectTasksTab";
import { ProjectMilestonesTab } from "@/modules/projects/components/ProjectMilestonesTab";
import { ProjectTeamTab } from "@/modules/projects/components/ProjectTeamTab";
import { ProjectTimeTab } from "@/modules/projects/components/ProjectTimeTab";
import { ProjectCostingTab } from "@/modules/projects/components/ProjectCostingTab";
import { ProjectGanttTab } from "@/modules/projects/components/ProjectGanttTab";

interface Project {
  id: string;
  project_number: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  progress: number;
  start_date: string | null;
  target_end_date: string | null;
  actual_end_date: string | null;
  budget_estimated: number;
  budget_actual: number;
  currency: string;
  tags: string[];
  contacts: { id: string; name: string; company: string; email: string; phone: string } | null;
  sales_orders: { id: string; so_number: string; status: string; total: number } | null;
  project_milestones: { id: string; title: string; due_date: string | null; completed_at: string | null; project_tasks: { id: string }[] }[];
  project_cost_items: unknown[];
}

const STATUS_COLORS: Record<string, string> = {
  planning: "bg-blue-100 text-blue-700",
  active: "bg-green-100 text-green-700",
  on_hold: "bg-amber-100 text-amber-700",
  completed: "bg-slate-100 text-slate-600",
  cancelled: "bg-red-100 text-red-600",
};

const TABS = ["Overview", "Tasks", "Milestones", "Timeline", "Team", "Time Tracking", "Costing"] as const;
type Tab = (typeof TABS)[number];

const fmt = (n: number) => new Intl.NumberFormat("en-MY", { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n);

export function ProjectDetailView({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [tab, setTab] = useState<Tab>("Overview");
  const [editingStatus, setEditingStatus] = useState(false);
  const [editingProgress, setEditingProgress] = useState(false);
  const [newProgress, setNewProgress] = useState(0);

  const load = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}`);
    if (!res.ok) { toast.error("Failed to load project"); setLoading(false); return; }
    const data = await res.json();
    setProject(data);
    setNewProgress(data.progress);
    setLoading(false);
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  async function updateField(field: string, value: unknown) {
    const res = await fetch(`/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: value }),
    });
    if (!res.ok) { toast.error("Update failed"); return; }
    const updated = await res.json();
    setProject((prev) => prev ? { ...prev, ...updated } : prev);
    toast.success("Updated");
  }

  async function deleteProject() {
    setDeleting(true);
    const res = await fetch(`/api/projects/${projectId}`, { method: "DELETE" });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      toast.error(body?.error ?? "Failed to delete project");
      setDeleting(false);
      return;
    }
    toast.success("Project deleted");
    router.push("/dashboard/projects");
    router.refresh();
  }

  if (loading) {
    return <div className="flex items-center justify-center py-20 text-slate-400"><Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading…</div>;
  }
  if (!project) {
    return <div className="text-center py-20 text-slate-500">Project not found</div>;
  }

  const milestonesDone = project.project_milestones?.filter((m) => m.completed_at).length ?? 0;
  const milestonesTotal = project.project_milestones?.length ?? 0;

  return (
    <div className="space-y-5">
      <Link href="/dashboard/projects" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Projects
      </Link>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <p className="text-xs font-mono text-slate-400">{project.project_number}</p>
          <h1 className="text-2xl font-semibold text-slate-900 mt-0.5">{project.title}</h1>
          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
            {editingStatus ? (
              <select value={project.status}
                onChange={(e) => { updateField("status", e.target.value); setEditingStatus(false); }}
                className="text-xs border rounded px-2 py-1" autoFocus onBlur={() => setEditingStatus(false)}>
                {["planning", "active", "on_hold", "completed", "cancelled"].map((s) => (
                  <option key={s} value={s}>{s.replace("_", " ")}</option>
                ))}
              </select>
            ) : (
              <Badge className={`${STATUS_COLORS[project.status]} cursor-pointer`} onClick={() => setEditingStatus(true)}>
                {project.status.replace("_", " ")}
              </Badge>
            )}
            <Badge className="bg-slate-100 text-slate-600 capitalize">{project.priority}</Badge>
            {/* Progress */}
            <div className="flex items-center gap-1.5">
              {editingProgress ? (
                <form onSubmit={(e) => { e.preventDefault(); updateField("progress", newProgress); setEditingProgress(false); }}
                  className="flex items-center gap-1">
                  <input type="number" min={0} max={100} value={newProgress}
                    onChange={(e) => setNewProgress(Number(e.target.value))}
                    className="w-14 text-xs border rounded px-1.5 py-0.5" autoFocus />
                  <button type="submit"><Check className="h-3.5 w-3.5 text-green-600" /></button>
                </form>
              ) : (
                <span className="text-xs text-slate-500 cursor-pointer flex items-center gap-1"
                  onClick={() => setEditingProgress(true)}>
                  {project.progress}% <Edit2 className="h-3 w-3" />
                </span>
              )}
            </div>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => setConfirmDelete(true)}
          className="text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 shrink-0"
        >
          <Trash2 className="h-4 w-4 mr-1.5" /> Delete
        </Button>
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={(open) => { if (!deleting) setConfirmDelete(open); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this project?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes{" "}
              <span className="font-medium text-slate-800">{project.title}</span> ({project.project_number})
              along with its tasks, milestones, team assignments, time entries and cost items.
              Quotations and invoices linked to it are kept, but lose the link. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); deleteProject(); }}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
            >
              {deleting ? (<><Loader2 className="h-4 w-4 animate-spin mr-1.5" /> Deleting…</>) : "Delete project"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200 pb-px">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors border-b-2 -mb-px ${
              tab === t ? "border-indigo-600 text-indigo-600" : "border-transparent text-slate-500 hover:text-slate-700"
            }`}>{t}</button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === "Overview" && (
        <div className="space-y-4">
          {/* Financial Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: "Budget", value: `RM ${fmt(Number(project.budget_estimated))}`, color: "text-slate-900" },
              { label: "Spent", value: `RM ${fmt(Number(project.budget_actual))}`, color: "text-orange-600" },
              { label: "Remaining", value: `RM ${fmt(Number(project.budget_estimated) - Number(project.budget_actual))}`, color: "text-green-600" },
              { label: "Milestones", value: `${milestonesDone}/${milestonesTotal}`, color: "text-indigo-600" },
            ].map((kpi) => (
              <Card key={kpi.label} className="rounded-xl">
                <CardContent className="p-4">
                  <p className="text-xs text-slate-500">{kpi.label}</p>
                  <p className={`text-lg font-semibold mt-0.5 ${kpi.color}`}>{kpi.value}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Details */}
          <Card className="rounded-xl">
            <CardContent className="p-5 space-y-3">
              {project.description && (
                <div><p className="text-xs text-slate-500 mb-1">Description</p><p className="text-sm text-slate-700">{project.description}</p></div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                {project.contacts && (
                  <div>
                    <p className="text-xs text-slate-500">Client</p>
                    <Link href={`/dashboard/contacts/${project.contacts.id}`} className="text-indigo-600 hover:underline">
                      {project.contacts.name}{project.contacts.company ? ` — ${project.contacts.company}` : ""}
                    </Link>
                  </div>
                )}
                {project.sales_orders && (
                  <div>
                    <p className="text-xs text-slate-500">Sales Order</p>
                    <Link href={`/dashboard/sales-orders/${project.sales_orders.id}`} className="text-indigo-600 hover:underline">
                      {project.sales_orders.so_number}
                    </Link>
                  </div>
                )}
                <div>
                  <p className="text-xs text-slate-500">Start Date</p>
                  <p className="text-slate-700">{project.start_date || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Target End Date</p>
                  <p className="text-slate-700">{project.target_end_date || "—"}</p>
                </div>
              </div>
              {/* Progress bar */}
              <div>
                <div className="flex justify-between text-xs text-slate-500 mb-1">
                  <span>Overall Progress</span><span>{project.progress}%</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-indigo-500 rounded-full transition-all" style={{ width: `${project.progress}%` }} />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "Tasks" && <ProjectTasksTab projectId={projectId} />}
      {tab === "Milestones" && <ProjectMilestonesTab projectId={projectId} />}
      {tab === "Timeline" && <ProjectGanttTab projectId={projectId} />}
      {tab === "Team" && <ProjectTeamTab projectId={projectId} />}
      {tab === "Time Tracking" && <ProjectTimeTab projectId={projectId} />}
      {tab === "Costing" && <ProjectCostingTab projectId={projectId} />}
    </div>
  );
}
