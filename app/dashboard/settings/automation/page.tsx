"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DEFAULT_SO_FLOW, SERVICE_SO_FLOW, type SOStatus } from "@/lib/sales/orderFlow";
import {
  ArrowLeft, Save, Loader2, Check,
  Package, Receipt, FileCheck,
  Zap, AlertTriangle,
  Users2, ClipboardList, Clock, Wrench,
} from "lucide-react";

/**
 * Automation Settings
 *
 * Each flag listed here is BACKED by code that actually checks it. Toggles
 * default to ON for things that are baseline behaviour (so disabling means
 * "skip the side effect"), and OFF for opt-in features that need extra config.
 *
 * If a flag is added here, it MUST be read by a route — otherwise it becomes
 * a "ghost toggle" that misleads users.
 */
/**
 * Optional middle stages of the sales-order flow. `draft` and `delivered` are
 * always present — an order has to start somewhere and `delivered` is what
 * settles payment — so the choice is only which of these to keep. Restricting
 * the UI this way makes an invalid flow unrepresentable.
 */
const OPTIONAL_SO_STAGES: { key: SOStatus; label: string; hint: string }[] = [
  { key: "confirmed", label: "Confirmed", hint: "Order accepted — reserves stock and sends the confirmation" },
  { key: "processing", label: "Processing", hint: "Being picked or prepared" },
  { key: "shipped", label: "Shipped", hint: "Handed to the carrier — deducts stock" },
];

interface AutoSettings {
  /** Ordered sales-order stages this workspace uses. */
  sales_order_flow: SOStatus[];
  // Sales-order lifecycle (read by /api/sales-orders/[id]/transition)
  inventory_enabled: boolean;
  accounting_enabled: boolean;
  tax_enabled: boolean;
  // Inventory alerts
  stock_alert: boolean;
  auto_tax_invoice: boolean;
  // HRM
  auto_leave_deduct: boolean;
  track_attendance: boolean;
  // Claims / Returns
  auto_notify_claim_status: boolean;
  auto_restock_on_return: boolean;
  // Quotations
  auto_expire_quotation: boolean;
  auto_create_service_job: boolean;
}

const defaults: AutoSettings = {
  sales_order_flow: DEFAULT_SO_FLOW,
  inventory_enabled: true,
  accounting_enabled: true,
  tax_enabled: true,
  stock_alert: true,
  auto_tax_invoice: true,
  auto_leave_deduct: true,
  track_attendance: false,
  auto_notify_claim_status: true,
  auto_restock_on_return: true,
  auto_expire_quotation: true,
  auto_create_service_job: false,
};

/** Only the boolean settings are rendered as toggles. */
type BooleanSettingKey = {
  [K in keyof AutoSettings]: AutoSettings[K] extends boolean ? K : never;
}[keyof AutoSettings];

interface FlagDef {
  key: BooleanSettingKey;
  label: string;
  description: string;
  icon: React.ElementType;
  color: string;
  group: "order" | "alerts" | "hrm" | "claims" | "quotation";
  /** If true, ships with side effects already on by default (baseline). */
  baseline?: boolean;
  /** Module page where the underlying workflow lives. */
  modulePath?: string;
}

const FLAGS: FlagDef[] = [
  // ── Order Lifecycle ──────────────────────────────────────────
  { key: "inventory_enabled", label: "Inventory side-effects on sales orders",
    description: "Reserve stock when an order is confirmed, deduct when shipped/delivered, release on cancellation. Turn off only if you manage stock outside the system.",
    icon: Package, color: "text-indigo-600", group: "order", baseline: true,
    modulePath: "/dashboard/sales-orders" },
  { key: "accounting_enabled", label: "Auto-record A/R on delivery",
    description: "Create an Accounts Receivable payment record automatically when a sales order is marked delivered.",
    icon: Receipt, color: "text-emerald-600", group: "order", baseline: true,
    modulePath: "/dashboard/accounting" },
  { key: "tax_enabled", label: "Tax invoice on order confirm",
    description: "Generate a tax invoice (e-Invoice / SST) when a sales order is confirmed. Requires Tax Compliance to be configured.",
    icon: FileCheck, color: "text-blue-600", group: "order", baseline: true,
    modulePath: "/dashboard/tax-compliance" },
  // ── Alerts ───────────────────────────────────────────────────
  { key: "stock_alert", label: "Low-stock notifications",
    description: "Send an in-app notification when an inventory adjustment drops an item to or below its reorder point.",
    icon: AlertTriangle, color: "text-red-600", group: "alerts", baseline: true,
    modulePath: "/dashboard/inventory" },

  // ── HRM ──────────────────────────────────────────────────────
  { key: "auto_leave_deduct", label: "Deduct leave balance when time off is recorded",
    description: "Automatically reduce an employee's annual/sick balance by the recorded days. Disable if you track balances elsewhere.",
    icon: Users2, color: "text-teal-600", group: "hrm", baseline: true,
    modulePath: "/dashboard/hrm" },
  { key: "track_attendance", label: "Track daily attendance",
    description: "Show the Attendance tab in HRM so you can clock in / clock out staff and mark Present / Absent / Late. Off by default — only useful for hourly or shift-based teams (F&B, retail, ops).",
    icon: Clock, color: "text-amber-600", group: "hrm",
    modulePath: "/dashboard/hrm" },

  // ── Claims ───────────────────────────────────────────────────
  { key: "auto_notify_claim_status", label: "Notify on claim status change",
    description: "In-app notification when a return / expense claim is approved, rejected, or settled.",
    icon: ClipboardList, color: "text-blue-600", group: "claims", baseline: true,
    modulePath: "/dashboard/returns" },
  { key: "auto_restock_on_return", label: "Auto-restock on return-to-stock",
    description: "Add returned items back to inventory when a claim is settled with type 'Return to Stock'. Disable if you inspect returns manually first.",
    icon: Package, color: "text-emerald-600", group: "claims", baseline: true,
    modulePath: "/dashboard/returns" },

  // ── Quotation ────────────────────────────────────────────────
  { key: "auto_expire_quotation", label: "Auto-expire stale quotations",
    description: "Mark quotations as 'expired' on read whenever their validity date passes. No background jobs required.",
    icon: Clock, color: "text-slate-600", group: "quotation", baseline: true,
    modulePath: "/dashboard/quotations" },
  { key: "auto_create_service_job", label: "Auto-create service job from service quotations",
    description: "When converting a service-template quotation to a sales order, also create a draft service job linked to that order.",
    icon: Wrench, color: "text-blue-600", group: "quotation",
    modulePath: "/dashboard/service-planning" },
];

const GROUPS: { id: FlagDef["group"]; label: string; hint: string }[] = [
  { id: "order",     label: "Sales Order Lifecycle",        hint: "Side effects on every sales-order transition." },
  { id: "alerts",    label: "Inventory Alerts",             hint: "Surface stock issues before they hurt." },
  { id: "hrm",       label: "HRM & Payroll",                hint: "Keep leave balances honest." },
  { id: "claims",    label: "Returns & Claims",             hint: "Reduce manual work for refunds & restocks." },
  { id: "quotation", label: "Quotations & Service Planning", hint: "Quote → invoice → service in one motion." },
];

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
        checked ? "bg-indigo-600" : "bg-slate-200"
      }`}
      aria-pressed={checked}
    >
      <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
        checked ? "translate-x-6" : "translate-x-1"
      }`} />
    </button>
  );
}

export default function AutomationSettingsPage() {
  const supabase = createClient();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [settings, setSettings] = useState<AutoSettings>(defaults);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("user_profiles")
        .select("automation_settings")
        .eq("id", user.id)
        .single();
      if (data?.automation_settings) {
        setSettings({ ...defaults, ...(data.automation_settings as Partial<AutoSettings>) });
      }
    }
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSave() {
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }

    // Merge into existing settings so we don't clobber sibling JSON keys like
    // `returns_settings`, etc that live in the same column.
    const { data: existing } = await supabase
      .from("user_profiles")
      .select("automation_settings")
      .eq("id", user.id)
      .single();
    const merged = {
      ...((existing?.automation_settings as Record<string, unknown>) ?? {}),
      ...settings,
    };

    await supabase
      .from("user_profiles")
      .upsert({ id: user.id, automation_settings: merged }, { onConflict: "id" });

    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  }

  return (
    <div className="max-w-2xl space-y-5">
      <div className="flex items-center gap-3">
        <Link href="/dashboard/settings" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 transition-colors">
          <ArrowLeft className="w-4 h-4" />
          Settings
        </Link>
      </div>

      <div className="crm-shell rounded-2xl p-5">
        <div className="flex items-center gap-2">
          <Zap className="w-5 h-5 text-yellow-500" />
          <h1 className="crm-title text-2xl font-semibold text-slate-900">Automation</h1>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Cross-module side effects that fire when key business events happen.
          Every toggle below is backed by live code — disable it and the side
          effect is skipped.
        </p>
      </div>

      <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 px-4 py-3 text-xs text-emerald-800 leading-relaxed">
        <strong>How this works.</strong> Modules are tightly integrated by default
        — a sales order automatically deducts stock, posts to accounting, raises a
        tax invoice, and emails the customer. Each row below lets you opt OUT of
        one of those side effects (e.g. you bookkeep externally so turn off
        accounting auto-link). Per-module preferences (returns approval threshold,
        quotation templates) live inside each module&apos;s own settings page.
      </div>

      {/* Sales order flow — which stages this business actually uses */}
      <Card className="rounded-2xl border-slate-200">
        <CardHeader className="pb-3">
          <CardTitle className="text-base text-slate-800">Sales order stages</CardTitle>
          <p className="text-xs text-slate-500 mt-1">
            The path an order takes from draft to done. A business selling
            services has nothing to pick or ship — turn those stages off and an
            order goes straight from confirmed to delivered.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(settings.sales_order_flow ?? DEFAULT_SO_FLOW).map((stage, i, arr) => (
              <span key={stage} className="flex items-center gap-1.5">
                <span className="px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 font-medium capitalize">
                  {stage}
                </span>
                {i < arr.length - 1 && <span className="text-slate-300">→</span>}
              </span>
            ))}
          </div>

          <div className="space-y-2">
            {OPTIONAL_SO_STAGES.map((stage) => {
              const flow = settings.sales_order_flow ?? DEFAULT_SO_FLOW;
              const on = flow.includes(stage.key);
              return (
                <label
                  key={stage.key}
                  className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50/60 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => {
                      // Rebuild in canonical order so the result is always valid.
                      const next = on
                        ? flow.filter((s) => s !== stage.key)
                        : DEFAULT_SO_FLOW.filter((s) => flow.includes(s) || s === stage.key);
                      setSettings((p) => ({ ...p, sales_order_flow: next }));
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800">{stage.label}</p>
                    <p className="text-[11px] text-slate-500">{stage.hint}</p>
                  </div>
                </label>
              );
            })}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="text-xs"
              onClick={() => setSettings((p) => ({ ...p, sales_order_flow: DEFAULT_SO_FLOW }))}
            >
              Selling goods
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="text-xs"
              onClick={() => setSettings((p) => ({ ...p, sales_order_flow: SERVICE_SO_FLOW }))}
            >
              Selling services
            </Button>
            <p className="text-[11px] text-slate-400">
              Orders already part-way through an old flow can still finish.
            </p>
          </div>
        </CardContent>
      </Card>

      {GROUPS.map((group) => {
        const groupFlags = FLAGS.filter((f) => f.group === group.id);
        if (groupFlags.length === 0) return null;
        return (
          <Card key={group.id}>
            <CardHeader>
              <CardTitle className="text-sm text-slate-700">{group.label}</CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">{group.hint}</p>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100">
              {groupFlags.map(({ key, label, description, icon: Icon, color, baseline, modulePath }) => (
                <div key={key} className="flex items-start gap-4 py-4 first:pt-0 last:pb-0">
                  <div className={`mt-0.5 w-9 h-9 rounded-xl bg-slate-50 flex items-center justify-center shrink-0 ${color}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <p className="font-medium text-sm text-slate-900">{label}</p>
                        {baseline ? (
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 bg-emerald-100 rounded px-1.5 py-0.5">
                            Baseline
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 bg-amber-100 rounded px-1.5 py-0.5">
                            Opt-in
                          </span>
                        )}
                      </div>
                      <Toggle
                        checked={settings[key]}
                        onChange={(v) => setSettings((p) => ({ ...p, [key]: v }))}
                      />
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{description}</p>
                    {modulePath && (
                      <Link
                        href={modulePath}
                        className="inline-block text-[11px] text-indigo-600 hover:text-indigo-800 mt-1.5"
                      >
                        Open module →
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        );
      })}

      <div className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-xs text-amber-700">
        <strong>Note:</strong> Disabling an automation does not undo past records.
        Stock already reserved, accounting entries already posted, and emails
        already sent will remain. Changes take effect on the next event.
      </div>

      <Button onClick={handleSave} disabled={saving}>
        {saving ? (
          <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Saving...</>
        ) : saved ? (
          <><Check className="w-4 h-4 mr-2" />Saved!</>
        ) : (
          <><Save className="w-4 h-4 mr-2" />Save Settings</>
        )}
      </Button>
    </div>
  );
}
