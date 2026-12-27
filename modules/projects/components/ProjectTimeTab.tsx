"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, Loader2, Trash2, Clock } from "lucide-react";

interface TimeEntry {
  id: string;
  entry_date: string;
  hours: number;
  description: string | null;
  billable: boolean;
  employees: { id: string; name: string } | null;
  project_tasks: { id: string; title: string } | null;
}

export function ProjectTimeTab({ projectId }: { projectId: string }) {
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [tasks, setTasks] = useState<{ id: string; title: string }[]>([]);
  const [employees, setEmployees] = useState<{ id: string; name: string }[]>([]);
  const [form, setForm] = useState({ task_id: "", employee_id: "", entry_date: new Date().toISOString().split("T")[0], hours: "", description: "", billable: true });

  const load = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}/time-entries`);
    if (!res.ok) return;
    setEntries(await res.json());
    setLoading(false);
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!adding) return;
    fetch(`/api/projects/${projectId}/tasks`).then((r) => r.json()).then((d) => setTasks(Array.isArray(d) ? d : []));
    fetch("/api/hrm/employees").then((r) => r.json()).then((d) => setEmployees(Array.isArray(d) ? d : d.data || []));
  }, [adding, projectId]);

  async function addEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!form.hours || Number(form.hours) <= 0) { toast.error("Hours required"); return; }
    const res = await fetch(`/api/projects/${projectId}/time-entries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, hours: Number(form.hours) }),
    });
    if (!res.ok) { toast.error("Failed"); return; }
    setAdding(false);
    setForm({ task_id: "", employee_id: "", entry_date: new Date().toISOString().split("T")[0], hours: "", description: "", billable: true });
    load();
    toast.success("Time entry logged");
  }

  async function deleteEntry(entryId: string) {
    const res = await fetch(`/api/projects/${projectId}/time-entries?entry_id=${entryId}`, { method: "DELETE" });
    if (!res.ok) { toast.error("Failed"); return; }
    load();
    toast.success("Deleted");
  }

  const totalHours = entries.reduce((s, e) => s + Number(e.hours), 0);
  const billableHours = entries.filter((e) => e.billable).reduce((s, e) => s + Number(e.hours), 0);

  if (loading) return <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading…</div>;

  return (
    <div className="space-y-3">
      {/* Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="rounded-xl"><CardContent className="p-4"><p className="text-xs text-slate-500">Total Hours</p><p className="text-lg font-semibold">{totalHours.toFixed(1)}h</p></CardContent></Card>
        <Card className="rounded-xl"><CardContent className="p-4"><p className="text-xs text-slate-500">Billable</p><p className="text-lg font-semibold text-green-600">{billableHours.toFixed(1)}h</p></CardContent></Card>
        <Card className="rounded-xl"><CardContent className="p-4"><p className="text-xs text-slate-500">Entries</p><p className="text-lg font-semibold">{entries.length}</p></CardContent></Card>
      </div>

      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-slate-700">Time Entries</h3>
        <Button size="sm" variant="outline" onClick={() => setAdding(!adding)}>
          <Plus className="h-3.5 w-3.5 mr-1" /> Log Time
        </Button>
      </div>

      {adding && (
        <Card className="rounded-xl">
          <CardContent className="p-4">
            <form onSubmit={addEntry} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-500">Date *</label>
                  <Input type="date" value={form.entry_date} onChange={(e) => setForm({ ...form, entry_date: e.target.value })} className="mt-1" />
                </div>
                <div>
                  <label className="text-xs text-slate-500">Hours *</label>
                  <Input type="number" step="0.25" min="0.25" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} className="mt-1" placeholder="2.5" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-500">Task</label>
                  <select value={form.task_id} onChange={(e) => setForm({ ...form, task_id: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm">
                    <option value="">— None —</option>
                    {tasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-500">Employee</label>
                  <select value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm">
                    <option value="">— None —</option>
                    {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.name}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs text-slate-500">Description</label>
                <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1" placeholder="What was done?" />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={form.billable} onChange={(e) => setForm({ ...form, billable: e.target.checked })} className="rounded" />
                Billable
              </label>
              <div className="flex gap-2">
                <Button type="submit" size="sm">Save</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {entries.length === 0 ? (
        <Card className="rounded-xl"><CardContent className="py-10 text-center text-slate-400"><Clock className="h-8 w-8 mx-auto mb-2 opacity-40" />No time entries yet</CardContent></Card>
      ) : (
        <Card className="rounded-xl">
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-slate-500">
                  <th className="p-3">Date</th><th className="p-3">Hours</th><th className="p-3">Person</th>
                  <th className="p-3">Task</th><th className="p-3">Description</th><th className="p-3"></th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id} className="border-b last:border-0 hover:bg-slate-50">
                    <td className="p-3 text-slate-600">{e.entry_date}</td>
                    <td className="p-3 font-medium">{Number(e.hours).toFixed(1)}h
                      {e.billable && <Badge className="ml-1 bg-green-100 text-green-700 text-[9px]">$</Badge>}
                    </td>
                    <td className="p-3 text-slate-500">{e.employees?.name || "—"}</td>
                    <td className="p-3 text-slate-500">{e.project_tasks?.title || "—"}</td>
                    <td className="p-3 text-slate-500 truncate max-w-[200px]">{e.description || "—"}</td>
                    <td className="p-3">
                      <button onClick={() => deleteEntry(e.id)} className="text-slate-300 hover:text-red-500"><Trash2 className="h-3.5 w-3.5" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
