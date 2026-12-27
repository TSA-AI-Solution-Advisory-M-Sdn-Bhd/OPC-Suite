"use client";

import { useState, useMemo, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Search, CheckCircle, Circle, Phone, Mail, Calendar, ClipboardList,
  MessageSquare, Check, Pencil, X, Save, Loader2, Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import Link from "next/link";

interface Activity {
  id: string;
  type: string;
  title: string;
  description: string | null;
  scheduled_at: string | null;
  completed_at: string | null;
  created_at: string;
  contact_id: string | null;
  contacts: { id: string; name: string } | null;
}

interface Props {
  initialActivities: Activity[];
  contacts: { id: string; name: string }[];
}

const TYPE_CONFIG: Record<string, { label: string; icon: React.ElementType; color: string; bg: string }> = {
  task: { label: "Task", icon: ClipboardList, color: "text-indigo-600", bg: "bg-indigo-50" },
  call: { label: "Call", icon: Phone, color: "text-green-600", bg: "bg-green-50" },
  email: { label: "Email", icon: Mail, color: "text-blue-600", bg: "bg-blue-50" },
  meeting: { label: "Meeting", icon: Calendar, color: "text-purple-600", bg: "bg-purple-50" },
  note: { label: "Note", icon: MessageSquare, color: "text-amber-600", bg: "bg-amber-50" },
};

export function ActivitiesListView({ initialActivities, contacts }: Props) {
  const [activities, setActivities] = useState(initialActivities);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Record<string, string>>({});
  const [savingEdit, setSavingEdit] = useState(false);

  const filtered = useMemo(() => {
    let list = activities;
    if (typeFilter !== "all") list = list.filter((a) => a.type === typeFilter);
    if (statusFilter === "pending") list = list.filter((a) => !a.completed_at);
    if (statusFilter === "completed") list = list.filter((a) => !!a.completed_at);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.description?.toLowerCase().includes(q) ||
          a.contacts?.name.toLowerCase().includes(q)
      );
    }
    return list;
  }, [activities, search, typeFilter, statusFilter]);

  const pending = activities.filter((a) => !a.completed_at).length;
  const completed = activities.filter((a) => !!a.completed_at).length;

  const markComplete = useCallback(async (id: string) => {
    const res = await fetch(`/api/activities/${id}/complete`, { method: "POST" });
    if (!res.ok) { toast.error("Failed to complete"); return; }
    setActivities((prev) => prev.map((a) => a.id === id ? { ...a, completed_at: new Date().toISOString() } : a));
    toast.success("Marked complete");
  }, []);

  const startEdit = useCallback((act: Activity) => {
    setEditForm({
      title: act.title,
      description: act.description ?? "",
      type: act.type,
      contact_id: act.contact_id ?? "",
    });
    setEditingId(act.id);
  }, []);

  const saveEdit = useCallback(async () => {
    if (!editingId) return;
    if (!editForm.title?.trim()) { toast.error("Title is required"); return; }
    setSavingEdit(true);
    const res = await fetch(`/api/activities/${editingId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: editForm.title,
        description: editForm.description || null,
        type: editForm.type,
        contact_id: editForm.contact_id || null,
      }),
    });
    if (res.ok) {
      const updated = await res.json();
      const contact = contacts.find((c) => c.id === updated.contact_id);
      setActivities((prev) =>
        prev.map((a) => a.id === editingId ? { ...updated, contacts: contact ?? null } : a)
      );
      setEditingId(null);
      toast.success("Activity updated");
    } else {
      toast.error("Failed to save");
    }
    setSavingEdit(false);
  }, [editingId, editForm, contacts]);

  const deleteActivity = useCallback(async (id: string) => {
    if (!confirm("Delete this activity?")) return;
    const res = await fetch(`/api/activities/${id}`, { method: "DELETE" });
    if (res.ok) {
      setActivities((prev) => prev.filter((a) => a.id !== id));
      toast.success("Activity deleted");
    } else {
      toast.error("Failed to delete");
    }
  }, []);

  const types = Array.from(new Set(activities.map((a) => a.type)));

  return (
    <div className="space-y-6">
      <div className="crm-shell flex items-center justify-between rounded-2xl p-5">
        <div>
          <h1 className="crm-title text-2xl font-semibold text-slate-900">Activities</h1>
          <p className="mt-1 text-sm text-slate-500">
            {activities.length} total — {pending} pending, {completed} completed
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Total", value: activities.length, color: "text-indigo-600", bg: "bg-indigo-50" },
          { label: "Pending", value: pending, color: "text-amber-600", bg: "bg-amber-50" },
          { label: "Completed", value: completed, color: "text-green-600", bg: "bg-green-50" },
          { label: "Types", value: types.length, color: "text-purple-600", bg: "bg-purple-50" },
        ].map((k) => (
          <Card key={k.label} className="border-slate-200/80 rounded-2xl">
            <CardContent className="p-4">
              <div className={cn("inline-flex p-2 rounded-lg mb-2", k.bg)}>
                <ClipboardList className={cn("h-4 w-4", k.color)} />
              </div>
              <div className="text-2xl font-bold text-slate-900">{k.value}</div>
              <div className="text-xs text-slate-500">{k.label}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
        <div className="relative flex-1 w-full sm:max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input placeholder="Search activities..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10 rounded-xl" />
        </div>
        <div className="flex gap-2 flex-wrap">
          {["all", "pending", "completed"].map((s) => (
            <Button key={s} variant={statusFilter === s ? "default" : "outline"} size="sm" className="rounded-xl capitalize" onClick={() => setStatusFilter(s)}>
              {s === "all" ? "All" : s}
            </Button>
          ))}
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button variant={typeFilter === "all" ? "default" : "outline"} size="sm" className="rounded-xl" onClick={() => setTypeFilter("all")}>All Types</Button>
          {types.map((t) => {
            const cfg = TYPE_CONFIG[t];
            return (
              <Button key={t} variant={typeFilter === t ? "default" : "outline"} size="sm" className="rounded-xl capitalize" onClick={() => setTypeFilter(t)}>
                {cfg?.label ?? t}
              </Button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        {filtered.map((act) => {
          const cfg = TYPE_CONFIG[act.type] ?? TYPE_CONFIG.task;
          const Icon = cfg.icon;
          const isDone = !!act.completed_at;
          const isEditing = editingId === act.id;

          if (isEditing) {
            return (
              <div key={act.id} className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/30 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-700">Edit Activity</span>
                  <div className="flex gap-2">
                    <Button size="sm" className="h-7 gap-1 text-xs" onClick={saveEdit} disabled={savingEdit}>
                      {savingEdit ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />} Save
                    </Button>
                    <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={() => setEditingId(null)} disabled={savingEdit}>
                      <X className="h-3 w-3" /> Cancel
                    </Button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">Title *</Label>
                    <Input value={editForm.title} onChange={(e) => setEditForm((p) => ({ ...p, title: e.target.value }))} className="h-8 text-sm" />
                  </div>
                  <div>
                    <Label className="text-xs">Type</Label>
                    <Select value={editForm.type} onValueChange={(v) => setEditForm((p) => ({ ...p, type: v }))}>
                      <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="task">Task</SelectItem>
                        <SelectItem value="call">Phone Call</SelectItem>
                        <SelectItem value="email">Email</SelectItem>
                        <SelectItem value="meeting">Meeting</SelectItem>
                        <SelectItem value="follow_up">Follow Up</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label className="text-xs">Description</Label>
                  <Textarea value={editForm.description} onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))} rows={2} className="text-sm" />
                </div>
                <div>
                  <Label className="text-xs">Contact</Label>
                  <Select value={editForm.contact_id || "__none__"} onValueChange={(v) => setEditForm((p) => ({ ...p, contact_id: v === "__none__" ? "" : v }))}>
                    <SelectTrigger className="h-8 text-sm"><SelectValue placeholder="No contact" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">No contact</SelectItem>
                      {contacts.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            );
          }

          return (
            <div key={act.id} className={cn("flex items-start gap-4 p-4 rounded-xl border transition-colors group", isDone ? "bg-slate-50/50 border-slate-100" : "bg-white border-slate-200 hover:border-indigo-200")}>
              <button
                onClick={() => !isDone && markComplete(act.id)}
                disabled={isDone}
                className={cn("mt-0.5 flex-shrink-0 rounded-full p-1 transition-colors", isDone ? "text-green-500" : "text-slate-300 hover:text-green-500")}
              >
                {isDone ? <CheckCircle className="h-5 w-5" /> : <Circle className="h-5 w-5" />}
              </button>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={cn("text-sm font-medium", isDone ? "text-slate-400 line-through" : "text-slate-900")}>{act.title}</span>
                  <Badge className={cn("rounded-full text-[10px] px-2 py-0.5", cfg.bg, cfg.color)}>
                    <Icon className="h-3 w-3 mr-1" />{cfg.label}
                  </Badge>
                </div>
                {act.description && <p className="text-xs text-slate-500 mt-1 line-clamp-2">{act.description}</p>}
                <div className="flex items-center gap-3 mt-2 text-xs text-slate-400">
                  {act.contacts && (
                    <Link href={`/dashboard/contacts/${act.contacts.id}`} className="text-indigo-500 hover:underline">{act.contacts.name}</Link>
                  )}
                  <span>{new Date(act.created_at).toLocaleDateString()}</span>
                  {act.scheduled_at && <span>Scheduled: {new Date(act.scheduled_at).toLocaleDateString()}</span>}
                  {act.completed_at && <span className="text-green-500">Done {new Date(act.completed_at).toLocaleDateString()}</span>}
                </div>
              </div>
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                <button onClick={() => startEdit(act)} className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors" title="Edit">
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button onClick={() => deleteActivity(act.id)} className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors" title="Delete">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && (
          <div className="py-12 text-center text-slate-400">No activities found</div>
        )}
      </div>
    </div>
  );
}
