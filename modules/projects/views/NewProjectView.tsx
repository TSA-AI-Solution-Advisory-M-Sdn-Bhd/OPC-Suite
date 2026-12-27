"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";

export function NewProjectView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const soId = searchParams.get("so_id");

  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    sales_order_id: soId || "",
    contact_id: "",
    priority: "medium",
    start_date: new Date().toISOString().split("T")[0],
    target_end_date: "",
    budget_estimated: "",
    currency: "MYR",
  });

  // Prefill from SO if so_id provided
  useEffect(() => {
    if (!soId) return;
    (async () => {
      const res = await fetch(`/api/sales-orders/${soId}`);
      if (!res.ok) return;
      const so = await res.json();
      setForm((prev) => ({
        ...prev,
        title: `Project for ${so.so_number}`,
        sales_order_id: so.id,
        contact_id: so.contact_id || "",
        budget_estimated: String(so.total || ""),
      }));
    })();
  }, [soId]);

  // Load contacts for dropdown
  const [contacts, setContacts] = useState<{ id: string; name: string; company: string }[]>([]);
  useEffect(() => {
    fetch("/api/contacts?limit=200").then((r) => r.json()).then((d) => {
      setContacts(Array.isArray(d) ? d : d.data || []);
    });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) { toast.error("Title is required"); return; }
    setSaving(true);
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        budget_estimated: form.budget_estimated ? Number(form.budget_estimated) : 0,
        sales_order_id: form.sales_order_id || null,
        contact_id: form.contact_id || null,
      }),
    });
    setSaving(false);
    if (!res.ok) { const e = await res.json(); toast.error(e.error || "Failed"); return; }
    const project = await res.json();
    toast.success(`Project ${project.project_number} created`);
    router.push(`/dashboard/projects/${project.id}`);
  }

  return (
    <div className="max-w-2xl space-y-5">
      <Link href="/dashboard/projects" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Back to Projects
      </Link>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-xl">New Project</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-sm font-medium text-slate-700">Title *</label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Project title" className="mt-1" />
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700">Description</label>
              <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-200 p-2.5 text-sm resize-none h-20 focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                placeholder="Brief project description" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium text-slate-700">Client</label>
                <select value={form.contact_id} onChange={(e) => setForm({ ...form, contact_id: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm">
                  <option value="">— Select —</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}{c.company ? ` (${c.company})` : ""}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700">Priority</label>
                <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm">
                  {["low", "medium", "high", "critical"].map((p) => (
                    <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium text-slate-700">Start Date</label>
                <Input type="date" value={form.start_date}
                  onChange={(e) => setForm({ ...form, start_date: e.target.value })} className="mt-1" />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700">Target End Date</label>
                <Input type="date" value={form.target_end_date}
                  onChange={(e) => setForm({ ...form, target_end_date: e.target.value })} className="mt-1" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium text-slate-700">Budget (Estimated)</label>
                <Input type="number" value={form.budget_estimated}
                  onChange={(e) => setForm({ ...form, budget_estimated: e.target.value })} className="mt-1" placeholder="0" />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700">Currency</label>
                <Input value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}
                  className="mt-1" />
              </div>
            </div>

            {form.sales_order_id && (
              <div className="rounded-lg bg-indigo-50 border border-indigo-100 p-3 text-sm text-indigo-700">
                Linked to Sales Order: <strong>{form.sales_order_id.slice(0, 8)}…</strong>
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <Button type="submit" disabled={saving} className="bg-indigo-600 hover:bg-indigo-700">
                {saving ? <><Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> Creating…</> : "Create Project"}
              </Button>
              <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
