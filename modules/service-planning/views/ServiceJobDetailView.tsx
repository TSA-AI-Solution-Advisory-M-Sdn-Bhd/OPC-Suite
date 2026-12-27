"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { toast } from "sonner";
import Link from "next/link";
import { format } from "date-fns";
import {
  ArrowLeft,
  CalendarClock,
  User,
  MapPin,
  FileText,
  Clock,
  Plus,
  Trash2,
  ChevronRight,
  Loader2,
  ExternalLink,
  Users,
  AlertCircle,
  CheckCircle2,
  CircleDot,
  Pencil,
  X,
  Save,
} from "lucide-react";

/* eslint-disable @typescript-eslint/no-explicit-any */

const STATUS_COLOR: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700",
  scheduled: "bg-blue-100 text-blue-700",
  in_progress: "bg-amber-100 text-amber-700",
  completed: "bg-green-100 text-green-700",
  cancelled: "bg-red-100 text-red-700",
};

const PRIORITY_COLOR: Record<string, string> = {
  low: "bg-slate-50 text-slate-600",
  normal: "bg-blue-50 text-blue-600",
  high: "bg-orange-50 text-orange-600",
  urgent: "bg-red-50 text-red-600",
};

const ROLE_COLOR: Record<string, string> = {
  lead: "bg-purple-100 text-purple-700",
  technician: "bg-blue-100 text-blue-700",
  assistant: "bg-slate-100 text-slate-600",
};

const STATUS_FLOW: Record<string, string | null> = {
  draft: "scheduled",
  scheduled: "in_progress",
  in_progress: "completed",
  completed: null,
  cancelled: null,
};

const STATUS_TIMELINE = [
  { key: "draft", label: "Draft", icon: CircleDot },
  { key: "scheduled", label: "Scheduled", icon: Clock },
  { key: "in_progress", label: "In Progress", icon: AlertCircle },
  { key: "completed", label: "Completed", icon: CheckCircle2 },
];

interface ServiceJobDetailViewProps {
  jobId: string;
}

export function ServiceJobDetailView({ jobId }: ServiceJobDetailViewProps) {
  const router = useRouter();
  const [job, setJob] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [transitioning, setTransitioning] = useState(false);
  const [employees, setEmployees] = useState<any[]>([]);
  const [selectedEmployee, setSelectedEmployee] = useState("");
  const [selectedRole, setSelectedRole] = useState("technician");
  const [assigning, setAssigning] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const startEdit = () => {
    if (!job) return;
    setEditForm({
      title: job.title ?? "",
      description: job.description ?? "",
      service_type: job.service_type ?? "maintenance",
      priority: job.priority ?? "normal",
      scheduled_date: job.scheduled_date ?? "",
      scheduled_start: job.scheduled_start ?? "",
      scheduled_end: job.scheduled_end ?? "",
      service_address: job.service_address ?? "",
      notes: job.notes ?? "",
    });
    setEditing(true);
  };

  const cancelEdit = () => {
    setEditing(false);
    setEditForm({});
  };

  const handleSaveEdit = async () => {
    setSaving(true);
    const payload: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(editForm)) {
      const original = (job as any)[k] ?? "";
      if (v !== original) {
        payload[k] = v || null;
      }
    }
    if (payload.title === null) {
      toast.error("Title is required");
      setSaving(false);
      return;
    }
    if (Object.keys(payload).length === 0) {
      setEditing(false);
      setSaving(false);
      return;
    }
    const res = await fetch(`/api/service-jobs/${jobId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      toast.success("Service job updated");
      setEditing(false);
      loadJob();
    } else {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error || "Failed to save");
    }
    setSaving(false);
  };

  const loadJob = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/service-jobs/${jobId}`);
    if (!res.ok) {
      toast.error("Failed to load service job");
      setLoading(false);
      return;
    }
    const { job: data } = await res.json();
    setJob(data);
    setLoading(false);
  }, [jobId]);

  const loadEmployees = useCallback(async () => {
    const res = await fetch("/api/hrm/employees");
    if (res.ok) {
      const data = await res.json();
      setEmployees(data.employees ?? data ?? []);
    }
  }, []);

  useEffect(() => {
    loadJob();
    loadEmployees();
  }, [loadJob, loadEmployees]);

  const handleTransition = async (newStatus: string) => {
    setTransitioning(true);
    const updates: any = { status: newStatus };
    if (newStatus === "in_progress") updates.actual_start = new Date().toISOString();
    if (newStatus === "completed") updates.actual_end = new Date().toISOString();

    const res = await fetch(`/api/service-jobs/${jobId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    if (res.ok) {
      toast.success(`Status updated to ${newStatus.replace("_", " ")}`);
      loadJob();
    } else {
      toast.error("Failed to update status");
    }
    setTransitioning(false);
  };

  const handleAssign = async () => {
    if (!selectedEmployee) {
      toast.error("Select an employee");
      return;
    }
    setAssigning(true);
    const res = await fetch(`/api/service-jobs/${jobId}/assignments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        employee_id: selectedEmployee,
        role: selectedRole,
      }),
    });
    if (res.ok) {
      toast.success("Staff assigned");
      setSelectedEmployee("");
      loadJob();
    } else {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error || "Failed to assign");
    }
    setAssigning(false);
  };

  const handleRemoveAssignment = async (assignmentId: string) => {
    const res = await fetch(`/api/service-jobs/${jobId}/assignments`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assignment_id: assignmentId }),
    });
    if (res.ok) {
      toast.success("Assignment removed");
      loadJob();
    } else {
      toast.error("Failed to remove assignment");
    }
  };

  const handleCancel = async () => {
    if (!confirm("Cancel this service job?")) return;
    await handleTransition("cancelled");
  };

  const handleDelete = async () => {
    if (!confirm("Permanently delete this service job?")) return;
    const res = await fetch(`/api/service-jobs/${jobId}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Job deleted");
      router.push("/dashboard/service-planning");
    } else {
      toast.error("Failed to delete");
    }
  };

  if (loading || !job) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
      </div>
    );
  }

  const nextStatus = STATUS_FLOW[job.status];
  const assignedIds = new Set((job.service_assignments ?? []).map((a: any) => a.employee_id));
  const availableEmployees = employees.filter((e: any) => !assignedIds.has(e.id));

  const statusIdx = STATUS_TIMELINE.findIndex((s) => s.key === job.status);

  return (
    <div className="max-w-3xl space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/dashboard/service-planning">
            <Button variant="ghost" size="icon" className="rounded-xl">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-semibold text-slate-900">{job.title}</h1>
              <Badge className={`text-xs ${STATUS_COLOR[job.status] ?? ""}`}>
                {job.status?.replace("_", " ")}
              </Badge>
              <Badge variant="outline" className={`text-xs ${PRIORITY_COLOR[job.priority] ?? ""}`}>
                {job.priority}
              </Badge>
            </div>
            <p className="text-sm text-slate-500 mt-0.5">
              {job.service_type?.charAt(0).toUpperCase() + job.service_type?.slice(1)} · Created {format(new Date(job.created_at), "dd MMM yyyy")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {!editing && (
            <Button variant="outline" size="sm" className="gap-1.5" onClick={startEdit}>
              <Pencil className="h-3.5 w-3.5" /> Edit
            </Button>
          )}
          {editing && (
            <>
              <Button size="sm" className="gap-1.5" onClick={handleSaveEdit} disabled={saving}>
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save
              </Button>
              <Button variant="ghost" size="sm" className="gap-1.5" onClick={cancelEdit} disabled={saving}>
                <X className="h-3.5 w-3.5" /> Cancel
              </Button>
            </>
          )}
          {!editing && nextStatus && (
            <Button
              className="gap-1"
              disabled={transitioning}
              onClick={() => handleTransition(nextStatus)}
            >
              {transitioning ? "Processing..." : `→ ${nextStatus.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())}`}
              <ChevronRight className="h-4 w-4" />
            </Button>
          )}
          {!editing && job.status !== "cancelled" && job.status !== "completed" && (
            <Button variant="outline" size="sm" onClick={handleCancel}>Cancel Job</Button>
          )}
          {!editing && job.status === "draft" && (
            <Button variant="destructive" size="sm" onClick={handleDelete}>Delete</Button>
          )}
        </div>
      </div>

      {/* Status Timeline */}
      <div className="bg-white rounded-xl border border-slate-100 p-4">
        <div className="flex items-center justify-between">
          {STATUS_TIMELINE.map((step, i) => {
            const Icon = step.icon;
            const reached = job.status === "cancelled" ? false : i <= statusIdx;
            return (
              <div key={step.key} className="flex items-center gap-2 flex-1">
                <div className={`flex items-center gap-1.5 ${reached ? "text-blue-600" : "text-slate-300"}`}>
                  <Icon className="w-4 h-4" />
                  <span className="text-xs font-medium">{step.label}</span>
                </div>
                {i < STATUS_TIMELINE.length - 1 && (
                  <div className={`flex-1 h-px ${i < statusIdx ? "bg-blue-400" : "bg-slate-200"}`} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Inline Edit Form */}
      {editing && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-1.5">
              <Pencil className="w-4 h-4 text-slate-400" /> Edit Service Job
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label className="text-xs">Title *</Label>
              <Input
                value={editForm.title}
                onChange={(e) => setEditForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Service job title"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Service Type</Label>
                <Select value={editForm.service_type} onValueChange={(v) => setEditForm((p) => ({ ...p, service_type: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="maintenance">Maintenance</SelectItem>
                    <SelectItem value="repair">Repair</SelectItem>
                    <SelectItem value="installation">Installation</SelectItem>
                    <SelectItem value="inspection">Inspection</SelectItem>
                    <SelectItem value="consultation">Consultation</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Priority</Label>
                <Select value={editForm.priority} onValueChange={(v) => setEditForm((p) => ({ ...p, priority: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="normal">Normal</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="urgent">Urgent</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="text-xs">Description</Label>
              <Textarea
                value={editForm.description}
                onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Describe the service work..."
                rows={3}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label className="text-xs">Scheduled Date</Label>
                <Input
                  type="date"
                  value={editForm.scheduled_date}
                  onChange={(e) => setEditForm((p) => ({ ...p, scheduled_date: e.target.value }))}
                />
              </div>
              <div>
                <Label className="text-xs">Start Time</Label>
                <Input
                  type="time"
                  value={editForm.scheduled_start}
                  onChange={(e) => setEditForm((p) => ({ ...p, scheduled_start: e.target.value }))}
                />
              </div>
              <div>
                <Label className="text-xs">End Time</Label>
                <Input
                  type="time"
                  value={editForm.scheduled_end}
                  onChange={(e) => setEditForm((p) => ({ ...p, scheduled_end: e.target.value }))}
                />
              </div>
            </div>
            <div>
              <Label className="text-xs">Service Address</Label>
              <Textarea
                value={editForm.service_address}
                onChange={(e) => setEditForm((p) => ({ ...p, service_address: e.target.value }))}
                placeholder="Service location address..."
                rows={2}
              />
            </div>
            <div>
              <Label className="text-xs">Notes</Label>
              <Textarea
                value={editForm.notes}
                onChange={(e) => setEditForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Additional notes..."
                rows={2}
              />
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Customer Info */}
        {job.contacts && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-1.5">
                <User className="w-4 h-4 text-slate-400" /> Customer
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <div className="font-medium">{job.contacts.name}</div>
              {job.contacts.company && <div className="text-slate-500">{job.contacts.company}</div>}
              {job.contacts.phone && <div className="text-slate-500">{job.contacts.phone}</div>}
              {job.contacts.email && <div className="text-slate-500">{job.contacts.email}</div>}
              <Link href={`/dashboard/contacts/${job.contacts.id}`} className="text-blue-600 text-xs flex items-center gap-1 mt-1">
                View Contact <ExternalLink className="w-3 h-3" />
              </Link>
            </CardContent>
          </Card>
        )}

        {/* Linked Sales Order */}
        {job.sales_orders && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-slate-400" /> Sales Order
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <div className="font-medium">{job.sales_orders.so_number}</div>
              <Badge className={`text-[10px] ${STATUS_COLOR[job.sales_orders.status] ?? "bg-slate-100"}`}>
                {job.sales_orders.status}
              </Badge>
              {job.sales_orders.total != null && (
                <div className="text-slate-500">
                  {job.sales_orders.currency ?? "USD"} {Number(job.sales_orders.total).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </div>
              )}
              <Link href={`/dashboard/sales-orders/${job.sales_orders.id}`} className="text-blue-600 text-xs flex items-center gap-1 mt-1">
                View Order <ExternalLink className="w-3 h-3" />
              </Link>
            </CardContent>
          </Card>
        )}

        {/* Linked Project */}
        {job.projects && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-slate-400" /> Project
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <div className="font-medium">{job.projects.title}</div>
              <div className="text-slate-500 font-mono text-xs">{job.projects.project_number}</div>
              <Link href={`/dashboard/projects/${job.projects.id}`} className="text-blue-600 text-xs flex items-center gap-1 mt-1">
                View Project <ExternalLink className="w-3 h-3" />
              </Link>
            </CardContent>
          </Card>
        )}

        {/* Schedule */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-slate-400" /> Schedule
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            {job.scheduled_date ? (
              <>
                <div className="font-medium">{format(new Date(job.scheduled_date), "EEEE, dd MMMM yyyy")}</div>
                {(job.scheduled_start || job.scheduled_end) && (
                  <div className="text-slate-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {job.scheduled_start?.slice(0, 5) ?? "—"} – {job.scheduled_end?.slice(0, 5) ?? "—"}
                  </div>
                )}
              </>
            ) : (
              <div className="text-slate-400 italic">No date scheduled</div>
            )}
            {job.actual_start && (
              <div className="text-xs text-slate-500 mt-2">
                Started: {format(new Date(job.actual_start), "dd MMM yyyy HH:mm")}
              </div>
            )}
            {job.actual_end && (
              <div className="text-xs text-slate-500">
                Completed: {format(new Date(job.actual_end), "dd MMM yyyy HH:mm")}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Address */}
        {job.service_address && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-slate-400" /> Service Location
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              <div className="whitespace-pre-line text-slate-700">{job.service_address}</div>
              <a
                href={`https://maps.google.com/?q=${encodeURIComponent(job.service_address)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 text-xs flex items-center gap-1 mt-2"
              >
                Open in Maps <ExternalLink className="w-3 h-3" />
              </a>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Description */}
      {job.description && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Description</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-sm text-slate-700 whitespace-pre-line">{job.description}</div>
          </CardContent>
        </Card>
      )}

      {/* Notes */}
      {job.notes && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Notes</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-sm text-slate-700 whitespace-pre-line">{job.notes}</div>
          </CardContent>
        </Card>
      )}

      {/* Assigned Staff */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-1.5">
            <Users className="w-4 h-4 text-slate-400" /> Assigned Staff
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {(job.service_assignments ?? []).length === 0 ? (
            <div className="text-sm text-slate-400 italic py-2">No staff assigned yet</div>
          ) : (
            <div className="space-y-2">
              {(job.service_assignments ?? []).map((a: any) => (
                <div key={a.id} className="flex items-center justify-between bg-slate-50 rounded-lg p-3">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-sm font-bold">
                      {a.employees?.name?.[0] ?? "?"}
                    </div>
                    <div>
                      <div className="text-sm font-medium text-slate-900">{a.employees?.name ?? "Unknown"}</div>
                      <div className="text-xs text-slate-500">{a.employees?.position ?? "—"}</div>
                    </div>
                    <Badge className={`text-[10px] ml-2 ${ROLE_COLOR[a.role] ?? ""}`}>{a.role}</Badge>
                  </div>
                  {job.status !== "completed" && job.status !== "cancelled" && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-slate-400 hover:text-red-500"
                      onClick={() => handleRemoveAssignment(a.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}

          {job.status !== "completed" && job.status !== "cancelled" && (
            <div className="flex items-end gap-2 pt-2 border-t border-slate-100">
              <div className="flex-1">
                <Select value={selectedEmployee} onValueChange={setSelectedEmployee}>
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder="Select employee..." />
                  </SelectTrigger>
                  <SelectContent>
                    {availableEmployees.length === 0 ? (
                      <div className="px-3 py-2 text-sm text-slate-400">No available employees</div>
                    ) : (
                      availableEmployees.map((e: any) => (
                        <SelectItem key={e.id} value={e.id}>
                          {e.name}{e.position ? ` — ${e.position}` : ""}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div className="w-32">
                <Select value={selectedRole} onValueChange={setSelectedRole}>
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="lead">Lead</SelectItem>
                    <SelectItem value="technician">Technician</SelectItem>
                    <SelectItem value="assistant">Assistant</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button size="sm" className="h-9 gap-1" onClick={handleAssign} disabled={assigning}>
                {assigning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                Assign
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
