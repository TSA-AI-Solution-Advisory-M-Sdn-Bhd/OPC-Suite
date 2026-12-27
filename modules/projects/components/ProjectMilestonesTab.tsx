"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, CheckCircle2, Circle, Loader2, Trash2 } from "lucide-react";

interface Milestone {
  id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  completed_at: string | null;
  sort_order: number;
  project_tasks: { id: string; status: string }[];
}

export function ProjectMilestonesTab({ projectId }: { projectId: string }) {
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ title: "", due_date: "" });

  const load = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}/milestones`);
    if (!res.ok) return;
    setMilestones(await res.json());
    setLoading(false);
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  async function addMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) return;
    const res = await fetch(`/api/projects/${projectId}/milestones`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, sort_order: milestones.length }),
    });
    if (!res.ok) { toast.error("Failed"); return; }
    setForm({ title: "", due_date: "" });
    setAdding(false);
    load();
    toast.success("Milestone added");
  }

  async function toggleComplete(m: Milestone) {
    const completed_at = m.completed_at ? null : new Date().toISOString();
    const res = await fetch(`/api/projects/${projectId}/milestones`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ milestone_id: m.id, completed_at }),
    });
    if (!res.ok) { toast.error("Failed"); return; }
    load();
  }

  async function deleteMilestone(id: string) {
    const res = await fetch(`/api/projects/${projectId}/milestones?milestone_id=${id}`, { method: "DELETE" });
    if (!res.ok) { toast.error("Failed"); return; }
    load();
    toast.success("Deleted");
  }

  if (loading) return <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading…</div>;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-slate-700">Milestones ({milestones.length})</h3>
        <Button size="sm" variant="outline" onClick={() => setAdding(!adding)}>
          <Plus className="h-3.5 w-3.5 mr-1" /> Add
        </Button>
      </div>

      {adding && (
        <Card className="rounded-xl">
          <CardContent className="p-4">
            <form onSubmit={addMilestone} className="flex gap-3 items-end">
              <div className="flex-1">
                <label className="text-xs text-slate-500">Title *</label>
                <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Milestone title" className="mt-1" autoFocus />
              </div>
              <div>
                <label className="text-xs text-slate-500">Due Date</label>
                <Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} className="mt-1" />
              </div>
              <Button type="submit" size="sm">Save</Button>
            </form>
          </CardContent>
        </Card>
      )}

      {milestones.length === 0 ? (
        <Card className="rounded-xl"><CardContent className="py-10 text-center text-slate-400">No milestones yet</CardContent></Card>
      ) : (
        <div className="space-y-2">
          {milestones.map((m, i) => {
            const tasksDone = m.project_tasks?.filter((t) => t.status === "done").length ?? 0;
            const tasksTotal = m.project_tasks?.length ?? 0;
            return (
              <Card key={m.id} className="rounded-xl">
                <CardContent className="p-4 flex items-center gap-3">
                  <button onClick={() => toggleComplete(m)} className="shrink-0">
                    {m.completed_at ? (
                      <CheckCircle2 className="h-5 w-5 text-green-500" />
                    ) : (
                      <Circle className="h-5 w-5 text-slate-300 hover:text-indigo-400 transition-colors" />
                    )}
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-medium ${m.completed_at ? "line-through text-slate-400" : "text-slate-800"}`}>{m.title}</p>
                    <div className="flex items-center gap-3 mt-0.5 text-xs text-slate-500">
                      {m.due_date && <span>Due: {m.due_date}</span>}
                      {tasksTotal > 0 && <span>Tasks: {tasksDone}/{tasksTotal}</span>}
                    </div>
                  </div>
                  <Badge variant="secondary" className="text-[10px]">#{i + 1}</Badge>
                  <button onClick={() => deleteMilestone(m.id)} className="text-slate-300 hover:text-red-500 transition-colors">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
