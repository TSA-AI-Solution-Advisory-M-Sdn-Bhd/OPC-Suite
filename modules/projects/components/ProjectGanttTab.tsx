"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Diamond } from "lucide-react";

interface Task {
  id: string;
  title: string;
  status: string;
  start_date: string | null;
  due_date: string | null;
  completed_at: string | null;
}

interface Milestone {
  id: string;
  title: string;
  due_date: string | null;
  completed_at: string | null;
}

const STATUS_COLORS: Record<string, string> = {
  todo: "#94a3b8",
  in_progress: "#3b82f6",
  review: "#f59e0b",
  done: "#22c55e",
};

function daysBetween(a: Date, b: Date) {
  return Math.ceil((b.getTime() - a.getTime()) / (86400000));
}

export function ProjectGanttTab({ projectId }: { projectId: string }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [tRes, mRes] = await Promise.all([
      fetch(`/api/projects/${projectId}/tasks`),
      fetch(`/api/projects/${projectId}/milestones`),
    ]);
    if (tRes.ok) setTasks(await tRes.json());
    if (mRes.ok) {
      const data = await mRes.json();
      setMilestones(Array.isArray(data) ? data : []);
    }
    setLoading(false);
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  const { rangeStart, rangeEnd, totalDays, items } = useMemo(() => {
    const allDates: Date[] = [];
    for (const t of tasks) {
      if (t.start_date) allDates.push(new Date(t.start_date));
      if (t.due_date) allDates.push(new Date(t.due_date));
    }
    for (const m of milestones) {
      if (m.due_date) allDates.push(new Date(m.due_date));
    }

    if (allDates.length === 0) {
      const now = new Date();
      return { rangeStart: now, rangeEnd: new Date(now.getTime() + 30 * 86400000), totalDays: 30, items: [] };
    }

    const minDate = new Date(Math.min(...allDates.map((d) => d.getTime())));
    const maxDate = new Date(Math.max(...allDates.map((d) => d.getTime())));

    const start = new Date(minDate.getTime() - 3 * 86400000);
    const end = new Date(maxDate.getTime() + 7 * 86400000);
    const days = Math.max(daysBetween(start, end), 14);

    const ganttItems: { type: "task" | "milestone"; id: string; title: string; startOffset: number; duration: number; color: string; completed: boolean }[] = [];

    for (const t of tasks) {
      if (!t.start_date && !t.due_date) continue;
      const s = t.start_date ? new Date(t.start_date) : t.due_date ? new Date(t.due_date) : start;
      const e = t.due_date ? new Date(t.due_date) : new Date(s.getTime() + 86400000);
      ganttItems.push({
        type: "task",
        id: t.id,
        title: t.title,
        startOffset: daysBetween(start, s),
        duration: Math.max(daysBetween(s, e), 1),
        color: STATUS_COLORS[t.status] || "#94a3b8",
        completed: t.status === "done",
      });
    }

    for (const m of milestones) {
      if (!m.due_date) continue;
      const d = new Date(m.due_date);
      ganttItems.push({
        type: "milestone",
        id: m.id,
        title: m.title,
        startOffset: daysBetween(start, d),
        duration: 0,
        color: m.completed_at ? "#22c55e" : "#6366f1",
        completed: !!m.completed_at,
      });
    }

    return { rangeStart: start, rangeEnd: end, totalDays: days, items: ganttItems };
  }, [tasks, milestones]);

  if (loading) return <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading timeline…</div>;

  if (items.length === 0) {
    return <Card className="rounded-xl"><CardContent className="py-10 text-center text-slate-400">No tasks or milestones with dates to display on timeline</CardContent></Card>;
  }

  // Generate week labels
  const weeks: { label: string; offset: number }[] = [];
  const cursor = new Date(rangeStart);
  while (cursor <= rangeEnd) {
    weeks.push({
      label: cursor.toLocaleDateString("en-MY", { month: "short", day: "numeric" }),
      offset: daysBetween(rangeStart, cursor),
    });
    cursor.setDate(cursor.getDate() + 7);
  }

  return (
    <Card className="rounded-xl overflow-hidden">
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <div style={{ minWidth: Math.max(totalDays * 20, 600) }}>
            {/* Week headers */}
            <div className="flex border-b bg-slate-50 px-3 py-2">
              <div className="w-48 shrink-0 text-xs font-medium text-slate-500">Item</div>
              <div className="flex-1 relative h-5">
                {weeks.map((w, i) => (
                  <span key={i} className="absolute text-[10px] text-slate-400 whitespace-nowrap"
                    style={{ left: `${(w.offset / totalDays) * 100}%` }}>
                    {w.label}
                  </span>
                ))}
              </div>
            </div>

            {/* Rows */}
            {items.map((item) => (
              <div key={item.id} className="flex items-center border-b last:border-0 hover:bg-slate-50/50 px-3 py-1.5">
                <div className="w-48 shrink-0 flex items-center gap-1.5 pr-3">
                  {item.type === "milestone" && <Diamond className="h-3 w-3 shrink-0" style={{ color: item.color, fill: item.color }} />}
                  <span className={`text-xs truncate ${item.completed ? "line-through text-slate-400" : "text-slate-700"}`}>
                    {item.title}
                  </span>
                </div>
                <div className="flex-1 relative h-6">
                  {item.type === "task" ? (
                    <div className="absolute h-4 rounded-full top-1"
                      style={{
                        left: `${(item.startOffset / totalDays) * 100}%`,
                        width: `${Math.max((item.duration / totalDays) * 100, 1)}%`,
                        backgroundColor: item.color,
                        opacity: item.completed ? 0.5 : 0.85,
                      }} />
                  ) : (
                    <div className="absolute top-0.5"
                      style={{ left: `${(item.startOffset / totalDays) * 100}%` }}>
                      <Diamond className="h-5 w-5" style={{ color: item.color, fill: item.color }} />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Legend */}
        <div className="flex gap-4 p-3 border-t bg-slate-50/50 text-[10px] text-slate-500 flex-wrap">
          {Object.entries(STATUS_COLORS).map(([status, color]) => (
            <span key={status} className="flex items-center gap-1">
              <span className="h-2 w-6 rounded-full inline-block" style={{ backgroundColor: color }} />
              <span className="capitalize">{status.replace("_", " ")}</span>
            </span>
          ))}
          <span className="flex items-center gap-1">
            <Diamond className="h-3 w-3 text-indigo-500 fill-indigo-500" /> Milestone
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
