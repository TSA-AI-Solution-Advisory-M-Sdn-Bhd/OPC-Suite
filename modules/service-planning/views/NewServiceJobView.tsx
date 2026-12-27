"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { ArrowLeft, Loader2, Save, CalendarClock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

/* eslint-disable @typescript-eslint/no-explicit-any */

const DEFAULT_SERVICE_TYPES = [
  "installation",
  "maintenance",
  "consultation",
  "training",
  "support",
  "other",
];

interface ServicePlanningConfig {
  service_types: string[];
  default_duration_minutes: number;
  default_priority: string;
  default_service_type: string;
}

const DEFAULT_CONFIG: ServicePlanningConfig = {
  service_types: DEFAULT_SERVICE_TYPES,
  default_duration_minutes: 60,
  default_priority: "normal",
  default_service_type: "other",
};

export function NewServiceJobView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const soId = searchParams.get("so_id");
  const supabase = createClient();

  const projectIdParam = searchParams.get("project_id");
  const [saving, setSaving] = useState(false);
  const [loadingPrefill, setLoadingPrefill] = useState(!!soId);
  const [contacts, setContacts] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  // Pulled from Settings → Service Planning. Drives the type/priority
  // dropdowns and the auto-end-time calculation.
  const [config, setConfig] = useState<ServicePlanningConfig>(DEFAULT_CONFIG);

  const [form, setForm] = useState({
    title: "",
    description: "",
    service_type: "other",
    priority: "normal",
    contact_id: "",
    sales_order_id: soId ?? "",
    project_id: projectIdParam ?? "",
    scheduled_date: "",
    scheduled_start: "",
    scheduled_end: "",
    service_address: "",
    notes: "",
  });

  useEffect(() => {
    async function loadData() {
      const [contactsRes, projectsRes, profileRes] = await Promise.all([
        supabase.from("contacts").select("id, name, company").order("name").limit(500),
        supabase.from("projects").select("id, project_number, title").in("status", ["planning", "active"]).order("title").limit(200),
        supabase.auth.getUser().then(async ({ data: { user } }) => {
          if (!user) return { data: null };
          return supabase
            .from("user_profiles")
            .select("module_settings")
            .eq("id", user.id)
            .maybeSingle();
        }),
      ]);
      setContacts(contactsRes.data ?? []);
      setProjects(projectsRes.data ?? []);

      const sp = ((profileRes.data?.module_settings ?? {}) as Record<string, unknown>)
        .service_planning_config as Partial<ServicePlanningConfig> | undefined;
      if (sp) {
        const merged: ServicePlanningConfig = {
          ...DEFAULT_CONFIG,
          ...sp,
          // Always make sure default_service_type is a member of
          // service_types — otherwise the Select shows blank.
          service_types:
            Array.isArray(sp.service_types) && sp.service_types.length > 0
              ? sp.service_types
              : DEFAULT_CONFIG.service_types,
        };
        setConfig(merged);
        // Apply user defaults to the form on first mount only.
        setForm((prev) => ({
          ...prev,
          service_type: prev.service_type === "other" ? merged.default_service_type : prev.service_type,
          priority: prev.priority === "normal" ? merged.default_priority : prev.priority,
        }));
      }
    }
    loadData();
  }, [supabase]);

  useEffect(() => {
    if (!soId) return;
    const orderId: string = soId;
    async function prefill() {
      setLoadingPrefill(true);
      const { data } = await supabase
        .from("sales_orders")
        .select("id, so_number, contacts(id, name, company, address), shipping_address")
        .eq("id", orderId)
        .single();
      if (data) {
        setForm((prev) => ({
          ...prev,
          title: `Service for ${data.so_number}`,
          contact_id: (data.contacts as any)?.id ?? "",
          sales_order_id: data.id,
          service_address: data.shipping_address ?? (data.contacts as any)?.address ?? "",
        }));
      }
      setLoadingPrefill(false);
    }
    prefill();
  }, [soId, supabase]);

  const handleChange = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async () => {
    if (!form.title.trim()) {
      toast.error("Title is required");
      return;
    }
    setSaving(true);
    const res = await fetch("/api/service-jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        contact_id: form.contact_id || null,
        sales_order_id: form.sales_order_id || null,
        project_id: form.project_id || null,
        scheduled_date: form.scheduled_date || null,
        scheduled_start: form.scheduled_start || null,
        scheduled_end: form.scheduled_end || null,
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error || "Failed to create job");
      setSaving(false);
      return;
    }

    const { job } = await res.json();
    toast.success("Service job created");
    router.push(`/dashboard/service-planning/${job.id}`);
  };

  if (loadingPrefill) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/dashboard/service-planning">
          <Button variant="ghost" size="icon" className="rounded-xl">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 flex items-center gap-2">
            <CalendarClock className="w-6 h-6 text-blue-600" />
            New Service Job
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {soId ? "Pre-filled from sales order" : "Create a new service job"}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Job Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Title *</Label>
            <Input
              value={form.title}
              onChange={(e) => handleChange("title", e.target.value)}
              placeholder="e.g. System Installation for ABC Corp"
            />
          </div>

          <div>
            <Label>Description</Label>
            <textarea
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[80px] focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={form.description}
              onChange={(e) => handleChange("description", e.target.value)}
              placeholder="Describe the service to be performed..."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label>Service Type</Label>
              <Select value={form.service_type} onValueChange={(v) => handleChange("service_type", v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {config.service_types.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t.charAt(0).toUpperCase() + t.slice(1)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Priority</Label>
              <Select value={form.priority} onValueChange={(v) => handleChange("priority", v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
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
            <Label>Customer (Contact)</Label>
            <Select value={form.contact_id || "__none__"} onValueChange={(v) => handleChange("contact_id", v === "__none__" ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Select a contact..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">— None —</SelectItem>
                {contacts.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}{c.company ? ` (${c.company})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {projects.length > 0 && (
            <div>
              <Label>Project (optional)</Label>
              <Select value={form.project_id || "__none__"} onValueChange={(v) => handleChange("project_id", v === "__none__" ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Link to a project..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— None —</SelectItem>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.project_number} — {p.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Schedule</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Scheduled Date</Label>
            <Input
              type="date"
              value={form.scheduled_date}
              onChange={(e) => handleChange("scheduled_date", e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label>Start Time</Label>
              <Input
                type="time"
                value={form.scheduled_start}
                onChange={(e) => {
                  const start = e.target.value;
                  setForm((prev) => {
                    // Auto-fill end time using the user's
                    // default_duration_minutes when end is blank, so a
                    // typical job only needs a single time entry. We
                    // preserve any explicit end the user set earlier.
                    if (start && !prev.scheduled_end) {
                      const [h, m] = start.split(":").map((s) => parseInt(s, 10));
                      if (Number.isFinite(h) && Number.isFinite(m)) {
                        const total = h * 60 + m + (config.default_duration_minutes || 60);
                        const eh = Math.floor(total / 60) % 24;
                        const em = total % 60;
                        const padded = `${String(eh).padStart(2, "0")}:${String(em).padStart(2, "0")}`;
                        return { ...prev, scheduled_start: start, scheduled_end: padded };
                      }
                    }
                    return { ...prev, scheduled_start: start };
                  });
                }}
              />
            </div>
            <div>
              <Label>End Time</Label>
              <Input
                type="time"
                value={form.scheduled_end}
                onChange={(e) => handleChange("scheduled_end", e.target.value)}
              />
            </div>
          </div>
          <div>
            <Label>Service Address</Label>
            <textarea
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[60px] focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={form.service_address}
              onChange={(e) => handleChange("service_address", e.target.value)}
              placeholder="Customer site address..."
            />
          </div>
          <div>
            <Label>Notes</Label>
            <textarea
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[60px] focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={form.notes}
              onChange={(e) => handleChange("notes", e.target.value)}
              placeholder="Internal notes..."
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-3">
        <Link href="/dashboard/service-planning">
          <Button variant="outline">Cancel</Button>
        </Link>
        <Button onClick={handleSubmit} disabled={saving} className="gap-2">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {saving ? "Saving..." : "Create Job"}
        </Button>
      </div>
    </div>
  );
}
