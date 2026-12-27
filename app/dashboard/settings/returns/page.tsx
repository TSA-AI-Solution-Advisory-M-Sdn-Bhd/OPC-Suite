"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { ArrowLeft, Save, Loader2, RotateCcw } from "lucide-react";
import Link from "next/link";

// Solo / OPC: returns are decided by the founder on the spot, so the legacy
// `auto_approve_threshold` and `review_sla_days` knobs have been retired. We
// keep `settlement_sla_days` as a self-imposed reminder.
interface ReturnsSettings {
  settlement_sla_days?: string;
  enable_customer_returns?: boolean;
  enable_supplier_returns?: boolean;
  notify_email?: string;
}

export default function ReturnsSettingsPage() {
  const supabase = createClient();
  const [settings, setSettings] = useState<ReturnsSettings>({
    settlement_sla_days: "7",
    enable_customer_returns: true,
    enable_supplier_returns: true,
    notify_email: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from("user_profiles").select("automation_settings").eq("id", user.id).single();
      const stored = ((data?.automation_settings ?? {}) as Record<string, unknown>)
        .returns_settings as Partial<ReturnsSettings> | undefined;
      if (stored) {
        setSettings((prev) => ({ ...prev, ...stored }));
      }
      setLoading(false);
    }
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save() {
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }
    const { data: existing } = await supabase.from("user_profiles").select("automation_settings").eq("id", user.id).single();
    const existingSettings = (existing?.automation_settings ?? {}) as Record<string, unknown>;
    const { error } = await supabase.from("user_profiles").upsert({
      id: user.id,
      automation_settings: { ...existingSettings, returns_settings: settings },
    } as never, { onConflict: "id" });
    setSaving(false);
    if (error) { toast.error(`Save failed: ${error.message}`); return; }
    toast.success("Returns settings saved");
  }

  if (loading) return <div className="flex items-center gap-2 text-slate-500 p-6"><Loader2 className="h-4 w-4 animate-spin" />Loading…</div>;

  return (
    <div className="max-w-2xl space-y-5">
      <Link href="/dashboard/settings" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="w-4 h-4" /> Settings
      </Link>
      <div className="crm-shell rounded-2xl p-5">
        <h1 className="crm-title text-2xl font-semibold text-slate-900 flex items-center gap-2">
          <RotateCcw className="h-6 w-6 text-orange-600" /> Returns Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">Configure return types, approval thresholds, and SLA</p>
      </div>

      <Card className="border-slate-200/80 rounded-2xl">
        <CardHeader className="px-5 pb-2"><CardTitle className="text-sm text-slate-700">Enabled Return Types</CardTitle></CardHeader>
        <CardContent className="px-5 pb-5 space-y-3">
          {[
            { key: "enable_customer_returns" as const, label: "Customer Returns", desc: "After-sales returns, refunds, warranty, defective items" },
            { key: "enable_supplier_returns" as const, label: "Supplier Returns", desc: "Short delivery, quality issues, wrong items from suppliers" },
          ].map(({ key, label, desc }) => (
            <div key={key} className="flex items-center gap-3 p-3 rounded-xl border border-slate-100">
              <input type="checkbox" id={key} checked={!!settings[key]} onChange={(e) => setSettings((s) => ({ ...s, [key]: e.target.checked }))} className="rounded" />
              <div>
                <label htmlFor={key} className="text-sm font-medium">{label}</label>
                <p className="text-xs text-slate-500">{desc}</p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="border-slate-200/80 rounded-2xl">
        <CardHeader className="px-5 pb-2"><CardTitle className="text-sm text-slate-700">Reminders</CardTitle></CardHeader>
        <CardContent className="px-5 pb-5 space-y-4">
          <div>
            <label className="text-sm font-medium">Settlement SLA (days)</label>
            <p className="text-xs text-slate-400 mt-0.5">Target days to settle a return after it&apos;s recorded.</p>
            <Input type="number" value={settings.settlement_sla_days || "7"} onChange={(e) => setSettings((s) => ({ ...s, settlement_sla_days: e.target.value }))} className="mt-1" />
          </div>
          <div>
            <label className="text-sm font-medium">Notification Email (optional)</label>
            <Input type="email" value={settings.notify_email || ""} onChange={(e) => setSettings((s) => ({ ...s, notify_email: e.target.value }))} placeholder="returns@yourcompany.com" className="mt-1" />
          </div>
        </CardContent>
      </Card>

      <Button onClick={save} disabled={saving} className="bg-orange-600 hover:bg-orange-700 text-white">
        {saving ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving…</> : <><Save className="h-4 w-4 mr-2" />Save Changes</>}
      </Button>
    </div>
  );
}
