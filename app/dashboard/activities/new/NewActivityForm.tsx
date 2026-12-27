"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Loader2 } from "lucide-react";
import Link from "next/link";

export function NewActivityForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();
  const [saving, setSaving] = useState(false);
  const [contacts, setContacts] = useState<{ id: string; name: string }[]>([]);
  const [deals, setDeals] = useState<{ id: string; title: string }[]>([]);
  const [form, setForm] = useState({
    type: "task",
    title: "",
    description: "",
    contact_id: searchParams.get("contact_id") ?? "",
    deal_id: searchParams.get("deal_id") ?? "",
    due_date: "",
    due_time: "",
    priority: "medium",
  });

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const [contactsRes, dealsRes] = await Promise.all([
        supabase.from("contacts").select("id, name").eq("user_id", user.id).order("name").limit(200),
        supabase.from("deals").select("id, title").eq("user_id", user.id).eq("status", "open").order("created_at", { ascending: false }).limit(50),
      ]);
      setContacts(contactsRes.data ?? []);
      setDeals(dealsRes.data ?? []);
    }
    load();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const dueDate = form.due_date
      ? new Date(`${form.due_date}${form.due_time ? "T" + form.due_time : "T09:00"}`).toISOString()
      : null;

    const { error } = await supabase.from("activities").insert({
      user_id: user.id,
      type: form.type,
      title: form.title,
      description: form.description || null,
      contact_id: form.contact_id || null,
      deal_id: form.deal_id || null,
      due_date: dueDate,
      priority: form.priority,
      status: "pending",
    });

    setSaving(false);
    if (!error) router.push("/dashboard/activities");
  }

  return (
    <div className="p-6 max-w-xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <Link href="/dashboard/activities">
          <Button variant="ghost" size="sm" className="gap-1.5">
            <ArrowLeft className="w-4 h-4" />Back
          </Button>
        </Link>
        <h1 className="text-xl font-bold text-slate-900">New Activity</h1>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select value={form.type} onValueChange={(v) => setForm((p) => ({ ...p, type: v }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="task">Task</SelectItem>
                <SelectItem value="call">Phone Call</SelectItem>
                <SelectItem value="email">Email</SelectItem>
                <SelectItem value="meeting">Meeting</SelectItem>
                <SelectItem value="follow_up">Follow Up</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Priority</Label>
            <Select value={form.priority} onValueChange={(v) => setForm((p) => ({ ...p, priority: v }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="low">Low</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="high">High</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Title *</Label>
          <Input required value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} placeholder="Activity title" />
        </div>

        <div className="space-y-1.5">
          <Label>Description</Label>
          <Textarea value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} placeholder="Notes or details..." rows={3} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Due Date</Label>
            <Input type="date" value={form.due_date} onChange={(e) => setForm((p) => ({ ...p, due_date: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <Label>Due Time</Label>
            <Input type="time" value={form.due_time} onChange={(e) => setForm((p) => ({ ...p, due_time: e.target.value }))} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Contact</Label>
          <Select value={form.contact_id || "__none__"} onValueChange={(v) => setForm((p) => ({ ...p, contact_id: v === "__none__" ? "" : v }))}>
            <SelectTrigger><SelectValue placeholder="No contact" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">No contact</SelectItem>
              {contacts.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>Deal</Label>
          <Select value={form.deal_id || "__none__"} onValueChange={(v) => setForm((p) => ({ ...p, deal_id: v === "__none__" ? "" : v }))}>
            <SelectTrigger><SelectValue placeholder="No deal" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">No deal</SelectItem>
              {deals.map((d) => (
                <SelectItem key={d.id} value={d.id}>{d.title}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button type="submit" className="w-full" disabled={saving}>
          {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Creating...</> : "Create Activity"}
        </Button>
      </form>
    </div>
  );
}
