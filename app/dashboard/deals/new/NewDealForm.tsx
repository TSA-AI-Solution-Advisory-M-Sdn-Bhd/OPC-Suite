"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Loader2 } from "lucide-react";
import Link from "next/link";

export function NewDealForm() {
  const router = useRouter();
  const supabase = createClient();
  const [saving, setSaving] = useState(false);
  const [contacts, setContacts] = useState<{ id: string; name: string }[]>([]);
  const [stages, setStages] = useState<{ id: string; name: string }[]>([]);
  const [form, setForm] = useState({
    title: "",
    value: "",
    currency: "MYR",
    stage_id: "",
    contact_id: "",
    expected_close_date: "",
    probability: "50",
    description: "",
  });

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const [contactsRes, stagesRes] = await Promise.all([
        supabase.from("contacts").select("id, name").eq("user_id", user.id).order("name").limit(200),
        supabase.from("pipeline_stages").select("id, name").eq("user_id", user.id).eq("type", "deal").order("order_index"),
      ]);
      setContacts(contactsRes.data ?? []);
      setStages(stagesRes.data ?? []);
      if (stagesRes.data?.[0]) setForm((p) => ({ ...p, stage_id: stagesRes.data![0].id }));
    }
    load();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    // stage_id is required by the schema — bail out gracefully if the user
    // hasn't picked one yet (the form already enforces it visually).
    if (!form.stage_id) {
      setSaving(false);
      return;
    }

    const { error } = await supabase.from("deals").insert({
      user_id: user.id,
      title: form.title,
      value: parseFloat(form.value) || 0,
      currency: form.currency,
      stage_id: form.stage_id,
      contact_id: form.contact_id || null,
      expected_close_date: form.expected_close_date || null,
      probability: parseInt(form.probability) || 50,
      description: form.description || null,
      status: "open",
    });

    setSaving(false);
    if (!error) router.push("/dashboard/deals");
  }

  return (
    <div className="p-6 max-w-xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <Link href="/dashboard/deals">
          <Button variant="ghost" size="sm" className="gap-1.5">
            <ArrowLeft className="w-4 h-4" />Back
          </Button>
        </Link>
        <h1 className="text-xl font-bold text-slate-900">New Deal</h1>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="space-y-1.5">
          <Label>Deal Title *</Label>
          <Input required value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} placeholder="e.g. Acme Corp — Enterprise License" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="col-span-2 space-y-1.5">
            <Label>Deal Value</Label>
            <Input type="number" min={0} step="0.01" value={form.value} onChange={(e) => setForm((p) => ({ ...p, value: e.target.value }))} placeholder="0.00" />
          </div>
          <div className="space-y-1.5">
            <Label>Currency</Label>
            <Select value={form.currency} onValueChange={(v) => setForm((p) => ({ ...p, currency: v }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {["MYR", "USD", "EUR", "GBP", "SGD", "CNY", "HKD"].map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Pipeline Stage</Label>
            <Select value={form.stage_id} onValueChange={(v) => setForm((p) => ({ ...p, stage_id: v }))}>
              <SelectTrigger><SelectValue placeholder="Select stage" /></SelectTrigger>
              <SelectContent>
                {stages.map((s) => (
                  <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Win Probability %</Label>
            <Input type="number" min={0} max={100} value={form.probability} onChange={(e) => setForm((p) => ({ ...p, probability: e.target.value }))} />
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
          <Label>Expected Close Date</Label>
          <Input type="date" value={form.expected_close_date} onChange={(e) => setForm((p) => ({ ...p, expected_close_date: e.target.value }))} />
        </div>

        <div className="space-y-1.5">
          <Label>Notes</Label>
          <Textarea value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} placeholder="Deal notes..." rows={3} />
        </div>

        <Button type="submit" className="w-full" disabled={saving}>
          {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Creating...</> : "Create Deal"}
        </Button>
      </form>
    </div>
  );
}
