"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { ArrowLeft, Save, Loader2, Receipt, Plus, X, RotateCcw } from "lucide-react";
import Link from "next/link";

// Solo / OPC workflow: no approval gate, so the legacy `auto_approve_threshold`
// and `review_sla_days` settings have been retired. We keep
// `reimbursement_sla_days` as a reminder of when the founder should pay
// themselves back.
interface ExpenseClaimsSettings {
  reimbursement_sla_days?: string;
  enable_ocr?: boolean;
  default_expense_categories?: string[];
}

// The built-in defaults — kept as the starting set for any new user. Users can
// add their own categories (e.g. "client_gifts") and remove the ones they
// don't need.
const DEFAULT_CATEGORIES = [
  "meals", "transport", "accommodation", "office_supplies",
  "entertainment", "training", "medical", "mileage", "communication", "other",
];

function normalizeCategory(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

export default function ExpenseClaimsSettingsPage() {
  const supabase = createClient();
  const [settings, setSettings] = useState<ExpenseClaimsSettings>({
    reimbursement_sla_days: "5",
    enable_ocr: true,
    default_expense_categories: [...DEFAULT_CATEGORIES],
  });
  const [newCategory, setNewCategory] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from("user_profiles").select("automation_settings").eq("id", user.id).single();
      const stored = ((data?.automation_settings ?? {}) as Record<string, unknown>)
        .expense_claims_settings as Partial<ExpenseClaimsSettings> | undefined;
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
      automation_settings: { ...existingSettings, expense_claims_settings: settings },
    } as never, { onConflict: "id" });
    setSaving(false);
    if (error) { toast.error(`Save failed: ${error.message}`); return; }
    toast.success("Expense claims settings saved");
  }

  function addCategory() {
    const normalized = normalizeCategory(newCategory);
    if (!normalized) {
      toast.error("Category name cannot be empty");
      return;
    }
    const existing = settings.default_expense_categories || [];
    if (existing.includes(normalized)) {
      toast.error("Category already exists");
      return;
    }
    setSettings((prev) => ({
      ...prev,
      default_expense_categories: [...existing, normalized],
    }));
    setNewCategory("");
  }

  function removeCategory(cat: string) {
    setSettings((prev) => ({
      ...prev,
      default_expense_categories: (prev.default_expense_categories || []).filter((c) => c !== cat),
    }));
  }

  function resetToDefaults() {
    setSettings((prev) => ({
      ...prev,
      default_expense_categories: [...DEFAULT_CATEGORIES],
    }));
  }

  if (loading) return <div className="flex items-center gap-2 text-slate-500 p-6"><Loader2 className="h-4 w-4 animate-spin" />Loading…</div>;

  const categories = settings.default_expense_categories || [];

  return (
    <div className="max-w-2xl space-y-5">
      <Link href="/dashboard/settings" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="w-4 h-4" /> Settings
      </Link>
      <div className="crm-shell rounded-2xl p-5">
        <h1 className="crm-title text-2xl font-semibold text-slate-900 flex items-center gap-2">
          <Receipt className="h-6 w-6 text-rose-600" /> Expense Claims Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">Configure OCR, expense categories and reimbursement SLA</p>
      </div>

      <Card className="border-slate-200/80 rounded-2xl">
        <CardHeader className="px-5 pb-2"><CardTitle className="text-sm text-slate-700">OCR Receipt Scanning</CardTitle></CardHeader>
        <CardContent className="px-5 pb-5">
          <div className="flex items-center gap-3 p-3 rounded-xl border border-slate-100">
            <input type="checkbox" id="enable_ocr" checked={!!settings.enable_ocr} onChange={(e) => setSettings((s) => ({ ...s, enable_ocr: e.target.checked }))} className="rounded" />
            <div>
              <label htmlFor="enable_ocr" className="text-sm font-medium">Enable OCR Auto-Fill</label>
              <p className="text-xs text-slate-500">Uses AI vision to extract receipt data and pre-fill claim forms (requires your own AI API key)</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-200/80 rounded-2xl">
        <CardHeader className="px-5 pb-2 flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-sm text-slate-700">Expense Categories</CardTitle>
            <p className="text-xs text-slate-500 mt-1">Add your own categories or remove the ones you don&apos;t use. These appear in the claim form and filters.</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={resetToDefaults}
            className="text-xs text-slate-500 hover:text-slate-800"
          >
            <RotateCcw className="h-3 w-3 mr-1" /> Reset
          </Button>
        </CardHeader>
        <CardContent className="px-5 pb-5 space-y-4">
          {/* Add new */}
          <div className="flex items-center gap-2">
            <Input
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="e.g. client_gifts, software, parking"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCategory();
                }
              }}
              className="flex-1"
            />
            <Button
              type="button"
              onClick={addCategory}
              className="bg-rose-600 hover:bg-rose-700 text-white"
              size="sm"
            >
              <Plus className="h-4 w-4 mr-1" /> Add
            </Button>
          </div>

          {/* Current list */}
          {categories.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-6">
              No categories yet — add one above or click <span className="font-medium">Reset</span> for defaults.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <span
                  key={cat}
                  className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-full border border-slate-200 bg-slate-50 text-sm text-slate-700"
                >
                  <span className="capitalize">{cat.replace(/_/g, " ")}</span>
                  <button
                    type="button"
                    onClick={() => removeCategory(cat)}
                    className="grid place-items-center h-5 w-5 rounded-full text-slate-400 hover:bg-rose-100 hover:text-rose-600 transition-colors"
                    aria-label={`Remove ${cat}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-slate-200/80 rounded-2xl">
        <CardHeader className="px-5 pb-2"><CardTitle className="text-sm text-slate-700">Reminders</CardTitle></CardHeader>
        <CardContent className="px-5 pb-5 space-y-4">
          <div>
            <label className="text-sm font-medium">Reimbursement SLA (days)</label>
            <p className="text-xs text-slate-400 mt-0.5">Target days to settle a claim after it&apos;s recorded.</p>
            <Input type="number" value={settings.reimbursement_sla_days || "5"} onChange={(e) => setSettings((s) => ({ ...s, reimbursement_sla_days: e.target.value }))} className="mt-1" />
          </div>
        </CardContent>
      </Card>

      <Button onClick={save} disabled={saving} className="bg-rose-600 hover:bg-rose-700 text-white">
        {saving ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving…</> : <><Save className="h-4 w-4 mr-2" />Save Changes</>}
      </Button>
    </div>
  );
}
