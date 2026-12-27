"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import Link from "next/link";
import { ArrowLeft, Loader2, AlertTriangle, Sparkles } from "lucide-react";
import { MODULE_DEFAULTS, type ModuleKey } from "@/lib/constants/modules";
import { recommendedModules, type BusinessType, type EmployeeSize } from "@/lib/constants/business-presets";

interface ModuleConfig {
  key: ModuleKey;
  label: string;
  description: string;
  dependsOn?: ModuleKey[];
  requiredBy?: ModuleKey[];
}

const MODULES: ModuleConfig[] = [
  { key: "contacts",        label: "Contacts",        description: "CRM contacts — customers, leads, and partners",                   requiredBy: ["sales_orders"] },
  { key: "products",        label: "Products",         description: "Product catalog — manage SKUs, pricing, and descriptions",       requiredBy: ["inventory", "sales_orders"] },
  { key: "inventory",       label: "Inventory",        description: "Stock management, movements, and physical counts",               dependsOn: ["products"], requiredBy: ["purchases"] },
  { key: "sales_orders",    label: "Sales Orders",     description: "Customer sales orders, invoicing, and pipeline",                 dependsOn: ["contacts", "products"] },
  { key: "sales_pipeline",  label: "Sales Pipeline",   description: "Kanban board view of sales orders by pipeline stage",           dependsOn: ["sales_orders"] },
  { key: "purchases",       label: "Purchases",        description: "Purchase orders and supplier procurement",                      dependsOn: ["suppliers", "inventory"] },
  { key: "suppliers",       label: "Suppliers",        description: "Vendor management, contacts, and payment terms",                requiredBy: ["purchases"] },
  { key: "accounting",      label: "Accounting",       description: "P&L, AR/AP aging, accounts, journals, recurring expenses, fixed assets, and loans" },
  { key: "tax_compliance",  label: "Tax Compliance",   description: "e-Invoice, SST/GST/VAT across multiple countries" },
  { key: "hrm",             label: "HRM",              description: "Employee management, departments, attendance, and leave tracking" },
  { key: "payroll",         label: "Payroll",          description: "Salary processing, statutory deductions (EPF/SOCSO/EIS/PCB)", dependsOn: ["hrm"] },
  { key: "return_goods",    label: "Returns",           description: "Customer after-sales returns and supplier quality returns with settlement workflow", dependsOn: ["sales_orders"] },
  { key: "expense_claims",  label: "Expense Claims",    description: "Employee expense reimbursement with receipt OCR scanning and approval workflow", dependsOn: ["hrm"] },
  { key: "documents",       label: "Documents",         description: "Document management — upload, categorize, and link files to contacts, orders, and suppliers" },
  { key: "deals",           label: "Deals",             description: "Deal tracking with pipeline stages, values, and win/loss analysis", dependsOn: ["contacts"] },
  { key: "activities",      label: "Activities",         description: "Tasks, calls, emails, and meetings — track all CRM activities" },
  { key: "notes",           label: "Notes",              description: "Free-form notes linked to contacts, deals, or standalone" },
  { key: "service_planning", label: "Service Planning",  description: "Schedule service staff to customer locations after sales orders", dependsOn: ["hrm"] },
  { key: "projects",          label: "Projects",           description: "Full project management — tasks, milestones, Gantt timeline, time tracking, and costing from confirmed sales orders", dependsOn: ["contacts"] },
  { key: "quotations",       label: "Quotations",        description: "Create and send quotations/proposals to clients, then convert to sales orders", dependsOn: ["contacts", "products"] },
  { key: "calendar",         label: "Calendar",          description: "Unified calendar view — see activities, meetings, deliveries, service jobs, and more in one place" },
];

const DEFAULT_SETTINGS: Record<ModuleKey, boolean> = MODULE_DEFAULTS;

const CACHE_KEY = "opc_module_settings_cache";

export default function ModulesSettingsPage() {
  const supabase = createClient();
  const [settings, setSettings] = useState<Record<ModuleKey, boolean>>(DEFAULT_SETTINGS);
  const [businessType, setBusinessType] = useState<BusinessType | null>(null);
  const [employeeSize, setEmployeeSize] = useState<EmployeeSize | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("user_profiles")
        .select("module_settings, business_type, employee_size")
        .eq("id", user.id)
        .single();
      if (data?.module_settings) {
        setSettings({ ...DEFAULT_SETTINGS, ...(data.module_settings as Record<string, boolean>) });
      }
      setBusinessType((data?.business_type as BusinessType | null) ?? null);
      setEmployeeSize((data?.employee_size as EmployeeSize | null) ?? null);
      setLoading(false);
    }
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function applyRecommended() {
    if (!businessType && !employeeSize) {
      toast.warning("Set your business type in Region & Localization first for tailored recommendations.");
      return;
    }
    setSettings(recommendedModules(businessType, employeeSize));
    toast.success("Recommended modules applied — review and save below.");
  }

  function toggle(key: ModuleKey) {
    const current = settings[key];
    const mod = MODULES.find((m) => m.key === key);

    if (current) {
      const blockers = (mod?.requiredBy ?? []).filter((dep) => settings[dep]);
      if (blockers.length > 0) {
        const labels = blockers.map((b) => MODULES.find((m) => m.key === b)?.label ?? b).join(", ");
        toast.error(`Cannot disable — required by: ${labels}`);
        return;
      }
    } else {
      const missing = (mod?.dependsOn ?? []).filter((dep) => !settings[dep]);
      if (missing.length > 0) {
        const labels = missing.map((b) => MODULES.find((m) => m.key === b)?.label ?? b).join(", ");
        toast.warning(`Enable first: ${labels}`);
        missing.forEach((dep) => setSettings((prev) => ({ ...prev, [dep]: true })));
      }
    }

    setSettings((prev) => ({ ...prev, [key]: !current }));
  }

  async function save() {
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }
    const { error } = await supabase
      .from("user_profiles")
      .upsert({ id: user.id, module_settings: settings }, { onConflict: "id" });
    setSaving(false);
    if (error) { toast.error(`Save failed: ${error.message}`); return; }
    // Invalidate sidebar cache so the reload picks up new settings immediately
    try { localStorage.removeItem(CACHE_KEY); } catch { /* ignore */ }
    toast.success("Module settings saved — applying changes…");
    setTimeout(() => window.location.reload(), 800);
  }

  if (loading) {
    return <div className="flex items-center gap-2 text-slate-500 text-sm p-6"><Loader2 className="h-4 w-4 animate-spin" />Loading…</div>;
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
        <h1 className="crm-title text-2xl font-semibold text-slate-900">Modules</h1>
        <p className="mt-1 text-sm text-slate-500">Enable or disable modules to customise your workspace. Changes affect the sidebar navigation.</p>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        Disabling a module hides it from the sidebar but does not delete your data.
      </div>

      {(businessType || employeeSize) && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/60 px-4 py-3 text-sm">
          <div>
            <p className="text-indigo-900 font-medium">Get a tailored set</p>
            <p className="text-indigo-700/80 text-xs mt-0.5">
              Based on{" "}
              {businessType && <span className="font-medium">{businessType}</span>}
              {businessType && employeeSize && " · "}
              {employeeSize && <span className="font-medium">{employeeSize.replace("_", " ")}</span>}
              {" "}— we&apos;ll pick modules that fit. You can still adjust below.
            </p>
          </div>
          <button
            onClick={applyRecommended}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Apply recommended
          </button>
        </div>
      )}

      <Card className="border-slate-200/80 rounded-2xl">
        <CardHeader className="pb-2 px-5">
          <CardTitle className="text-sm text-slate-700">Available Modules</CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5 space-y-2">
          {MODULES.map((mod) => {
            const enabled = settings[mod.key];
            return (
              <div
                key={mod.key}
                className={`flex items-center gap-4 p-3 rounded-xl border transition-colors ${
                  enabled ? "border-slate-200 bg-white" : "border-slate-100 bg-slate-50"
                }`}
              >
                <div className="flex-1">
                  <p className={`font-medium text-sm ${enabled ? "text-slate-900" : "text-slate-400"}`}>{mod.label}</p>
                  <p className={`text-xs mt-0.5 ${enabled ? "text-slate-500" : "text-slate-400"}`}>{mod.description}</p>
                  {mod.dependsOn && mod.dependsOn.length > 0 && (
                    <p className="text-xs text-slate-400 mt-0.5">Requires: {mod.dependsOn.map((d) => MODULES.find((m) => m.key === d)?.label ?? d).join(", ")}</p>
                  )}
                </div>
                <Badge
                  className={`text-xs cursor-pointer select-none shrink-0 ${
                    enabled ? "bg-green-100 text-green-700 hover:bg-green-200" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                  }`}
                  onClick={() => toggle(mod.key)}
                >
                  {enabled ? "Enabled" : "Disabled"}
                </Badge>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Button onClick={save} disabled={saving} className="bg-indigo-600 hover:bg-indigo-700">
        {saving ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving…</> : "Save Changes"}
      </Button>
    </div>
  );
}
