"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, GripVertical, Loader2 } from "lucide-react";

interface Task {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  due_date: string | null;
  sort_order: number;
  estimated_hours: number | null;
  employees: { id: string; name: string } | null;
  contacts: { id: string; name: string } | null;
  project_milestones: { title: string } | null;
}

const COLUMNS = ["todo", "in_progress", "review", "done"] as const;
const COL_LABELS: Record<string, string> = { todo: "To Do", in_progress: "In Progress", review: "Review", done: "Done" };
const COL_COLORS: Record<string, string> = { todo: "border-slate-300", in_progress: "border-blue-400", review: "border-amber-400", done: "border-green-400" };

const PRIORITY_DOT: Record<string, string> = { low: "bg-slate-300", medium: "bg-blue-400", high: "bg-orange-400" };

export function ProjectTasksTab({ projectId }: { projectId: string }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"kanban" | "list">("kanban");
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}/tasks`);
    if (!res.ok) return;
    setTasks(await res.json());
    setLoading(false);
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  async function addTask(status: string) {
    if (!newTitle.trim()) return;
    const res = await fetch(`/api/projects/${projectId}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newTitle, status }),
    });
    if (!res.ok) { toast.error("Failed to add task"); return; }
    setNewTitle("");
    setAddingTo(null);
    load();
    toast.success("Task added");
  }

  async function moveTask(taskId: string, newStatus: string) {
    const res = await fetch(`/api/projects/${projectId}/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    if (!res.ok) { toast.error("Failed"); return; }
    load();
  }

  if (loading) return <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading tasks…</div>;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Button variant={view === "kanban" ? "default" : "outline"} size="sm" onClick={() => setView("kanban")}>Kanban</Button>
        <Button variant={view === "list" ? "default" : "outline"} size="sm" onClick={() => setView("list")}>List</Button>
      </div>

      {view === "kanban" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {COLUMNS.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col);
            return (
              <div key={col} className={`rounded-xl border-t-2 ${COL_COLORS[col]} bg-slate-50/50 p-3 min-h-[200px]`}>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-medium text-slate-700">{COL_LABELS[col]}</h3>
                  <Badge variant="secondary" className="text-[10px]">{colTasks.length}</Badge>
                </div>
                <div className="space-y-2">
                  {colTasks.map((t) => (
                    <Card key={t.id} className="rounded-lg shadow-sm cursor-grab">
                      <CardContent className="p-3">
                        <div className="flex items-start gap-2">
                          <GripVertical className="h-4 w-4 text-slate-300 mt-0.5 shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-slate-800 truncate">{t.title}</p>
                            <div className="flex items-center gap-2 mt-1">
                              <span className={`h-2 w-2 rounded-full ${PRIORITY_DOT[t.priority] || "bg-slate-300"}`} />
                              {t.due_date && <span className="text-[10px] text-slate-400">{t.due_date}</span>}
                              {(t.employees || t.contacts) && (
                                <span className="text-[10px] text-slate-500 truncate">{t.employees?.name || t.contacts?.name}</span>
                              )}
                            </div>
                          </div>
                        </div>
                        {col !== "done" && (
                          <div className="flex gap-1 mt-2">
                            {COLUMNS.filter((c) => c !== col).map((c) => (
                              <button key={c} onClick={() => moveTask(t.id, c)}
                                className="text-[10px] text-slate-400 hover:text-indigo-600 transition-colors px-1">
                                → {COL_LABELS[c]}
                              </button>
                            ))}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
                {addingTo === col ? (
                  <form onSubmit={(e) => { e.preventDefault(); addTask(col); }} className="mt-2">
                    <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="Task title" className="text-sm" autoFocus />
                    <div className="flex gap-1 mt-1">
                      <Button type="submit" size="sm" className="text-xs">Add</Button>
                      <Button type="button" size="sm" variant="ghost" className="text-xs"
                        onClick={() => { setAddingTo(null); setNewTitle(""); }}>Cancel</Button>
                    </div>
                  </form>
                ) : (
                  <button onClick={() => setAddingTo(col)}
                    className="mt-2 flex items-center gap-1 text-xs text-slate-400 hover:text-indigo-600 transition-colors">
                    <Plus className="h-3.5 w-3.5" /> Add task
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <Card className="rounded-xl">
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-slate-500">
                  <th className="p-3">Title</th><th className="p-3">Status</th><th className="p-3">Priority</th>
                  <th className="p-3">Assignee</th><th className="p-3">Due Date</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((t) => (
                  <tr key={t.id} className="border-b last:border-0 hover:bg-slate-50">
                    <td className="p-3 font-medium text-slate-800">{t.title}</td>
                    <td className="p-3"><Badge variant="secondary" className="text-[10px] capitalize">{t.status.replace("_", " ")}</Badge></td>
                    <td className="p-3"><span className={`inline-block h-2 w-2 rounded-full ${PRIORITY_DOT[t.priority]}`} /> <span className="ml-1 capitalize">{t.priority}</span></td>
                    <td className="p-3 text-slate-500">{t.employees?.name || t.contacts?.name || "—"}</td>
                    <td className="p-3 text-slate-500">{t.due_date || "—"}</td>
                  </tr>
                ))}
                {tasks.length === 0 && (
                  <tr><td colSpan={5} className="p-6 text-center text-slate-400">No tasks yet</td></tr>
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
