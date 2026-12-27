"use client";

import { useState, useEffect, useCallback, Fragment } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  Wallet, Plus, ChevronLeft, Printer, Check, X, Edit2,
  ArrowRight, DollarSign, Users, Trash2, Loader2,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { format } from "date-fns";
import { CsvToolbar } from "@/components/ui/CsvToolbar";
import { createClient } from "@/lib/supabase/client";
import { useCompanyInfo, type CompanyInfo } from "@/hooks/useCompanyInfo";
import { buildLetterheadHTML } from "@/lib/templates/letterhead";
import {
  getPayrollAdapter,
  type PayrollAdapter,
  type PayrollCountryCapabilities,
  type DeductionType,
} from "@/modules/payroll/adapters";

interface PayrollRun {
  id: string; period_start: string; period_end: string; status: string;
  total_gross: number; total_deductions: number; total_net: number;
  run_date: string | null; notes: string | null; created_at: string;
}

interface PayrollItem {
  id: string; payroll_run_id: string; employee_id: string;
  basic_salary: number; overtime: number; allowances: number; gross: number;
  epf_employee: number; epf_employer: number;
  socso_employee: number; socso_employer: number;
  eis_employee: number; eis_employer: number;
  pcb_tax: number; other_deductions: number; net_pay: number;
  deductions?: Record<string, number>;
  employer_deductions?: Record<string, number>;
  country_code?: string;
  employees?: {
    id: string; name: string; employee_id: string; position: string | null;
    department: string | null; bank_name: string | null; bank_account: string | null;
  } | null;
}

interface ReimbursementClaim {
  id: string;
  claim_number: string;
  title: string;
  amount_claimed: number;
  amount_approved: number | null;
  expense_category: string | null;
}

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600",
  processing: "bg-amber-100 text-amber-700",
  completed: "bg-green-100 text-green-700",
  cancelled: "bg-red-100 text-red-700",
};

function getEmployeeDeductionKeys(cap: PayrollCountryCapabilities): DeductionType[] {
  return cap.deduction_types.filter((d) => d.side === "employee" || d.side === "both");
}

function getItemDeductionValue(item: PayrollItem, key: string): number {
  if (item.deductions && key in item.deductions) return Number(item.deductions[key]) || 0;
  const bag = item as unknown as Record<string, unknown>;
  if (key in bag) return Number(bag[key]) || 0;
  return 0;
}

function getItemTotalEmployeeDeductions(item: PayrollItem, keys: DeductionType[]): number {
  return keys.reduce((sum, d) => sum + getItemDeductionValue(item, d.key), 0);
}

export function PayrollDashboardView() {
  const [runs, setRuns] = useState<PayrollRun[]>([]);
  const [runToDelete, setRunToDelete] = useState<PayrollRun | null>(null);
  const [deletingRun, setDeletingRun] = useState(false);
  const [selectedRun, setSelectedRun] = useState<(PayrollRun & { items: PayrollItem[] }) | null>(null);
  const [showNewRun, setShowNewRun] = useState(false);
  const [newRunForm, setNewRunForm] = useState({
    period_start: format(new Date(new Date().getFullYear(), new Date().getMonth(), 1), "yyyy-MM-dd"),
    period_end: format(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0), "yyyy-MM-dd"),
    notes: "",
  });
  const [editingItem, setEditingItem] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<PayrollItem>>({});
  const [loading, setLoading] = useState(false);

  // Claims that have been folded into the currently-selected run, grouped
  // by `payroll_item_id`. We fetch this only for the open run (small set)
  // so the cost stays bounded — most operators run a few employees a
  // month, so this is at most a few dozen rows.
  const [reimbursementsByItem, setReimbursementsByItem] = useState<
    Record<string, ReimbursementClaim[]>
  >({});
  const [expandedReimbursements, setExpandedReimbursements] =
    useState<string | null>(null);

  const [adapter, setAdapter] = useState<PayrollAdapter | null>(null);
  const [countryCode, setCountryCode] = useState("MY");
  const companyInfo = useCompanyInfo();

  useEffect(() => {
    async function loadCountry() {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: profile } = await supabase
        .from("user_profiles")
        .select("country_code")
        .eq("id", user.id)
        .single();
      const code = profile?.country_code || "MY";
      setCountryCode(code);
      setAdapter(getPayrollAdapter(code));
    }
    loadCountry();
  }, []);

  const cap = adapter?.capabilities;
  const employeeDeductionKeys = cap ? getEmployeeDeductionKeys(cap) : [];
  const fmtCurrency = adapter ? (n: number) => adapter.formatCurrency(n) : (n: number) => `$ ${n.toFixed(2)}`;

  const fetchRuns = useCallback(async () => {
    const res = await fetch("/api/payroll/runs");
    if (res.ok) setRuns(await res.json());
  }, []);

  const deleteRun = useCallback(async () => {
    if (!runToDelete) return;
    setDeletingRun(true);
    const res = await fetch(`/api/payroll/runs/${runToDelete.id}`, { method: "DELETE" });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      toast.error(body?.error ?? "Failed to delete payroll run");
      setDeletingRun(false);
      return;
    }
    const result = (await res.json()) as { claims_reverted?: number };
    setRuns((prev) => prev.filter((r) => r.id !== runToDelete.id));
    setRunToDelete(null);
    setDeletingRun(false);
    toast.success(
      result.claims_reverted
        ? `Payroll run deleted — ${result.claims_reverted} expense claim(s) returned to draft`
        : "Payroll run deleted"
    );
  }, [runToDelete]);

  const fetchRunDetail = useCallback(async (id: string) => {
    const res = await fetch(`/api/payroll/runs/${id}`);
    if (!res.ok) return;
    const detail = (await res.json()) as PayrollRun & { items: PayrollItem[] };
    setSelectedRun(detail);

    // Group claims linked to this run's payroll_items so we can show a
    // breakdown under each allowances cell. We do a single query keyed
    // on `payroll_item_id IN (...)` instead of one per row.
    const itemIds = detail.items.map((i) => i.id);
    if (itemIds.length === 0) {
      setReimbursementsByItem({});
      return;
    }
    const supabase = createClient();
    const { data: linked } = await supabase
      .from("claims")
      .select("id, claim_number, title, amount_claimed, amount_approved, expense_category, payroll_item_id")
      .in("payroll_item_id", itemIds);
    const grouped: Record<string, ReimbursementClaim[]> = {};
    for (const c of linked ?? []) {
      const key = (c as { payroll_item_id?: string }).payroll_item_id;
      if (!key) continue;
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push({
        id: c.id,
        claim_number: c.claim_number,
        title: c.title,
        amount_claimed: Number(c.amount_claimed),
        amount_approved: c.amount_approved == null ? null : Number(c.amount_approved),
        expense_category: c.expense_category,
      });
    }
    setReimbursementsByItem(grouped);
  }, []);

  useEffect(() => { fetchRuns(); }, [fetchRuns]);

  async function createRun() {
    setLoading(true);
    try {
      const res = await fetch("/api/payroll/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newRunForm),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      const run = await res.json();
      toast.success("Payroll run created");
      setShowNewRun(false);
      fetchRuns();
      fetchRunDetail(run.id);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  async function updateRunStatus(id: string, status: string) {
    const res = await fetch(`/api/payroll/runs/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      toast.success(`Run marked as ${status}`);
      fetchRuns();
      if (selectedRun?.id === id) fetchRunDetail(id);
    }
  }

  async function saveItemEdit(item: PayrollItem) {
    const res = await fetch(`/api/payroll/runs/${item.payroll_run_id}/items`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId: item.id, ...editForm }),
    });
    if (res.ok) {
      toast.success("Item updated");
      setEditingItem(null);
      setEditForm({});
      if (selectedRun) fetchRunDetail(selectedRun.id);
    } else {
      toast.error("Failed to update");
    }
  }

  function printPayslip(item: PayrollItem, run: PayrollRun) {
    const win = window.open("", "_blank", "width=800,height=700");
    if (!win) return;
    const emp = item.employees;
    const labels = adapter?.getPayslipLabels() ?? { earnings_title: "Earnings", deductions_title: "Deductions", currency_symbol: "$", statutory_name: "Deductions" };
    const cs = labels.currency_symbol;

    const earningsRows = [
      `<tr><td>Basic Salary</td><td class="amount">${Number(item.basic_salary).toFixed(2)}</td></tr>`,
      Number(item.overtime) > 0 ? `<tr><td>Overtime</td><td class="amount">${Number(item.overtime).toFixed(2)}</td></tr>` : "",
      Number(item.allowances) > 0 ? `<tr><td>Allowances</td><td class="amount">${Number(item.allowances).toFixed(2)}</td></tr>` : "",
      `<tr class="total-row"><td>Gross Pay</td><td class="amount">${Number(item.gross).toFixed(2)}</td></tr>`,
    ].filter(Boolean).join("\n");

    const deductionRows = employeeDeductionKeys
      .map((d) => {
        const val = getItemDeductionValue(item, d.key);
        if (val === 0) return "";
        return `<tr><td>${d.label}</td><td class="amount">${val.toFixed(2)}</td></tr>`;
      })
      .filter(Boolean)
      .join("\n");

    const payslipBody = `
<div style="display:flex;justify-content:flex-end;margin-bottom:16px;font-size:12px;color:#64748b">
  <div style="text-align:right">
    <div><strong>Period:</strong> ${run.period_start} to ${run.period_end}</div>
    <div><strong>Run Date:</strong> ${run.run_date ?? format(new Date(), "yyyy-MM-dd")}</div>
    <div><strong>Country:</strong> ${cap?.flag ?? ""} ${cap?.country_name ?? countryCode}</div>
  </div>
</div>

<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:16px;margin-bottom:20px;display:grid;grid-template-columns:1fr 1fr;gap:8px">
  <div><div style="font-size:11px;color:#94a3b8;text-transform:uppercase">Employee Name</div><div style="font-size:13px;font-weight:600;color:#1e293b">${emp?.name ?? "—"}</div></div>
  <div><div style="font-size:11px;color:#94a3b8;text-transform:uppercase">Employee ID</div><div style="font-size:13px;font-weight:600;color:#1e293b">${emp?.employee_id ?? "—"}</div></div>
  <div><div style="font-size:11px;color:#94a3b8;text-transform:uppercase">Position</div><div style="font-size:13px;font-weight:600;color:#1e293b">${emp?.position ?? "—"}</div></div>
  <div><div style="font-size:11px;color:#94a3b8;text-transform:uppercase">Department</div><div style="font-size:13px;font-weight:600;color:#1e293b">${emp?.department ?? "—"}</div></div>
  ${emp?.bank_name ? `<div><div style="font-size:11px;color:#94a3b8;text-transform:uppercase">Bank</div><div style="font-size:13px;font-weight:600;color:#1e293b">${emp.bank_name}</div></div>` : ""}
  ${emp?.bank_account ? `<div><div style="font-size:11px;color:#94a3b8;text-transform:uppercase">Account No.</div><div style="font-size:13px;font-weight:600;color:#1e293b">${emp.bank_account}</div></div>` : ""}
</div>

<table>
  <thead><tr><th>${labels.earnings_title}</th><th class="amount">Amount (${cs})</th></tr></thead>
  <tbody>${earningsRows}</tbody>
</table>

<table>
  <thead><tr><th>${labels.deductions_title}</th><th class="amount">Amount (${cs})</th></tr></thead>
  <tbody>${deductionRows}</tbody>
</table>

<table>
  <tbody>
    <tr class="total-row"><td style="font-size:16px;font-weight:800;color:#059669;background:#f0fdf4">NET PAY</td><td class="amount" style="text-align:right;font-size:16px;font-weight:800;color:#059669;background:#f0fdf4">${cs} ${Number(item.net_pay).toFixed(2)}</td></tr>
  </tbody>
</table>`;

    const html = buildLetterheadHTML(companyInfo, payslipBody, {
      title: "PAYSLIP",
      subtitle: `${run.period_start} to ${run.period_end}`,
    });

    win.document.write(html);
    win.document.close();
    setTimeout(() => win.print(), 300);
  }

  function printAllPayslips(run: PayrollRun & { items: PayrollItem[] }) {
    toast.info(`Printing ${run.items.length} payslips...`);
    run.items.forEach((item, i) => {
      setTimeout(() => printPayslip(item, run), i * 600);
    });
  }

  if (!selectedRun) {
    return (
      <div className="space-y-5">
        <div className="crm-shell rounded-2xl p-5">
          <div className="flex items-center gap-3">
            <h1 className="crm-title text-2xl font-semibold text-slate-900">Payroll</h1>
            {cap && (
              <Badge className="bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs">
                {cap.flag} {cap.country_name}
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {cap ? `Process monthly salaries with statutory deductions (${cap.notes ?? cap.deduction_types.filter(d => d.side === "employee").map(d => d.short).join(" / ")})` : "Loading payroll configuration…"}
          </p>
        </div>

        <div className="flex justify-end">
          <Button onClick={() => setShowNewRun(true)}>
            <Plus className="h-4 w-4 mr-1.5" /> New Payroll Run
          </Button>
        </div>

        {showNewRun && (
          <Card className="border-indigo-200 bg-indigo-50/50">
            <CardHeader className="pb-3"><CardTitle className="text-sm">New Payroll Run</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Period Start *</Label>
                  <Input type="date" value={newRunForm.period_start} onChange={(e) => setNewRunForm((p) => ({ ...p, period_start: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <Label>Period End *</Label>
                  <Input type="date" value={newRunForm.period_end} onChange={(e) => setNewRunForm((p) => ({ ...p, period_end: e.target.value }))} />
                </div>
                <div className="col-span-2 space-y-1">
                  <Label>Notes</Label>
                  <Input value={newRunForm.notes} onChange={(e) => setNewRunForm((p) => ({ ...p, notes: e.target.value }))} placeholder="Optional notes" />
                </div>
              </div>
              <p className="text-xs text-slate-500">Active employees will be auto-populated with base salaries and statutory deductions for {cap?.country_name ?? "your country"}.</p>
              <div className="flex gap-2">
                <Button onClick={createRun} disabled={loading}><Check className="h-4 w-4 mr-1" /> Create Run</Button>
                <Button variant="ghost" onClick={() => setShowNewRun(false)}><X className="h-4 w-4 mr-1" /> Cancel</Button>
              </div>
            </CardContent>
          </Card>
        )}

        {runs.length === 0 ? (
          <div className="text-center py-16 text-slate-400">
            <Wallet className="h-12 w-12 mx-auto mb-3 opacity-40" />
            <p className="font-medium">No payroll runs yet</p>
            <p className="text-sm mt-1">Create your first payroll run to get started</p>
          </div>
        ) : (
          <div className="space-y-3">
            {runs.map((run) => (
              <Card key={run.id} className="border-slate-200 rounded-2xl hover:shadow-md transition-shadow cursor-pointer"
                onClick={() => fetchRunDetail(run.id)}>
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {format(new Date(run.period_start + "T00:00:00"), "MMM yyyy")} Payroll
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">{run.period_start} to {run.period_end}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="font-bold text-slate-900">{fmtCurrency(run.total_net)}</div>
                        <div className="text-xs text-slate-400">Net Pay</div>
                      </div>
                      <Badge className={STATUS_COLORS[run.status] ?? ""}>{run.status}</Badge>
                      <button
                        type="button"
                        aria-label="Delete payroll run"
                        title="Delete payroll run"
                        onClick={(e) => { e.stopPropagation(); setRunToDelete(run); }}
                        className="p-1.5 rounded-lg text-slate-300 hover:text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      <ArrowRight className="h-4 w-4 text-slate-300" />
                    </div>
                  </div>
                  {(run.total_gross > 0) && (
                    <div className="mt-3 flex gap-6 text-xs text-slate-500">
                      <span>Gross: <strong className="text-slate-700">{fmtCurrency(run.total_gross)}</strong></span>
                      <span>Deductions: <strong className="text-slate-700">{fmtCurrency(run.total_deductions)}</strong></span>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <AlertDialog
          open={runToDelete !== null}
          onOpenChange={(open) => { if (!open && !deletingRun) setRunToDelete(null); }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this payroll run?</AlertDialogTitle>
              <AlertDialogDescription>
                {runToDelete && (
                  <>
                    This permanently deletes the{" "}
                    <span className="font-medium text-slate-800">
                      {format(new Date(runToDelete.period_start + "T00:00:00"), "MMM yyyy")}
                    </span>{" "}
                    payroll run and every payslip in it. Any expense claim that was paid out
                    through this run is returned to draft, so it is not left marked as paid —
                    it will be picked up again by your next payroll run. This cannot be undone.
                  </>
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deletingRun}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={(e) => { e.preventDefault(); deleteRun(); }}
                disabled={deletingRun}
                className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
              >
                {deletingRun ? (<><Loader2 className="h-4 w-4 animate-spin mr-1.5" /> Deleting…</>) : "Delete run"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    );
  }

  const run = selectedRun;
  const totalGross = run.items.reduce((s, i) => s + Number(i.gross), 0);
  const totalNet = run.items.reduce((s, i) => s + Number(i.net_pay), 0);
  const totalDeductions = totalGross - totalNet;

  function reimbursementTotal(itemId: string): number {
    const list = reimbursementsByItem[itemId] || [];
    return list.reduce(
      (sum, c) => sum + (c.amount_approved ?? c.amount_claimed ?? 0),
      0
    );
  }
  const totalReimbursements = run.items.reduce(
    (s, i) => s + reimbursementTotal(i.id),
    0
  );

  const deductionTotals: Record<string, number> = {};
  for (const d of employeeDeductionKeys) {
    deductionTotals[d.key] = run.items.reduce((s, i) => s + getItemDeductionValue(i, d.key), 0);
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-4">
        <Button variant="ghost" size="sm" onClick={() => setSelectedRun(null)}>
          <ChevronLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <div className="flex-1">
          <h1 className="text-xl font-semibold text-slate-900">
            {format(new Date(run.period_start + "T00:00:00"), "MMMM yyyy")} Payroll Run
          </h1>
          <p className="text-sm text-slate-500">{run.period_start} — {run.period_end} {cap ? `· ${cap.flag} ${cap.country_name}` : ""}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge className={STATUS_COLORS[run.status] ?? ""}>{run.status}</Badge>
          {run.status === "draft" && (
            <Button size="sm" onClick={() => updateRunStatus(run.id, "completed")}>
              <Check className="h-4 w-4 mr-1" /> Finalise
            </Button>
          )}
          <CsvToolbar
            exportFilename={`payroll-${run.period_start}.csv`}
            onExport={async () => run.items.map((item) => {
              const row: Record<string, unknown> = {
                employee_id: item.employees?.employee_id ?? "",
                name: item.employees?.name ?? "",
                position: item.employees?.position ?? "",
                department: item.employees?.department ?? "",
                basic_salary: item.basic_salary,
                overtime: item.overtime,
                allowances: item.allowances,
                gross: item.gross,
              };
              for (const d of employeeDeductionKeys) {
                row[d.key] = getItemDeductionValue(item, d.key);
              }
              row.net_pay = item.net_pay;
              return row;
            })}
          />
          <Button variant="outline" size="sm" onClick={() => printAllPayslips(run)}>
            <Printer className="h-4 w-4 mr-1" /> Print All Payslips
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
        {[
          { label: "Employees", value: String(run.items.length), icon: Users, color: "text-indigo-600" },
          { label: "Total Gross", value: fmtCurrency(totalGross), icon: DollarSign, color: "text-sky-600" },
          { label: "Total Deductions", value: fmtCurrency(totalDeductions), icon: X, color: "text-red-500" },
          ...(totalReimbursements > 0
            ? [
                {
                  label: "Reimbursements",
                  value: fmtCurrency(totalReimbursements),
                  icon: Wallet,
                  color: "text-indigo-600",
                },
              ]
            : []),
          { label: "Total Net Pay", value: fmtCurrency(totalNet), icon: Wallet, color: "text-emerald-600" },
        ].map(({ label, value, icon: Icon, color }) => (
          <Card key={label} className="rounded-2xl border-slate-200">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-2">
                <Icon className={`h-4 w-4 ${color}`} />
                <span className="text-xs text-slate-500">{label}</span>
              </div>
              <div className="font-bold text-slate-900 text-lg">{value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[900px]">
              <thead>
                <tr className="border-b bg-slate-50">
                  <th className="px-4 py-3 text-left font-medium text-slate-500">Employee</th>
                  <th className="px-4 py-3 text-right font-medium text-slate-500">Basic</th>
                  <th className="px-4 py-3 text-right font-medium text-slate-500">OT</th>
                  <th className="px-4 py-3 text-right font-medium text-slate-500">Allow.</th>
                  <th className="px-4 py-3 text-right font-medium text-slate-500">Gross</th>
                  {employeeDeductionKeys.map((d) => (
                    <th key={d.key} className="px-4 py-3 text-right font-medium text-slate-500" title={d.label}>{d.short}</th>
                  ))}
                  <th className="px-4 py-3 text-right font-medium text-slate-500 text-emerald-700">Net Pay</th>
                  <th className="px-4 py-3 w-20"></th>
                </tr>
              </thead>
              <tbody>
                {run.items.map((item) => {
                  const claims = reimbursementsByItem[item.id] || [];
                  const reimbAmt = reimbursementTotal(item.id);
                  const isExpanded = expandedReimbursements === item.id;
                  const colSpan = 6 + employeeDeductionKeys.length;

                  return (
                    <Fragment key={item.id}>
                      <tr className="border-b last:border-0 hover:bg-slate-50">
                        {editingItem === item.id ? (
                          <>
                            <td className="px-4 py-2">
                              <div className="font-medium text-slate-900">{item.employees?.name}</div>
                              <div className="text-xs text-slate-400">{item.employees?.employee_id}</div>
                            </td>
                            <td className="px-4 py-2"><Input type="number" className="w-24 text-right" value={editForm.basic_salary ?? item.basic_salary} onChange={(e) => setEditForm((p) => ({ ...p, basic_salary: Number(e.target.value) }))} /></td>
                            <td className="px-4 py-2"><Input type="number" className="w-20 text-right" value={editForm.overtime ?? item.overtime} onChange={(e) => setEditForm((p) => ({ ...p, overtime: Number(e.target.value) }))} /></td>
                            <td className="px-4 py-2"><Input type="number" className="w-24 text-right" value={editForm.allowances ?? item.allowances} onChange={(e) => setEditForm((p) => ({ ...p, allowances: Number(e.target.value) }))} /></td>
                            <td className="px-4 py-2 text-right text-slate-500 text-xs">auto</td>
                            {employeeDeductionKeys.map((d) => (
                              <td key={d.key} className="px-4 py-2 text-xs text-slate-400 text-right">auto</td>
                            ))}
                            <td className="px-4 py-2 text-right text-slate-500 text-xs">auto</td>
                            <td className="px-4 py-2">
                              <div className="flex gap-1">
                                <button onClick={() => saveItemEdit(item)} className="p-1.5 rounded-lg bg-green-50 text-green-700 hover:bg-green-100"><Check className="h-3.5 w-3.5" /></button>
                                <button onClick={() => { setEditingItem(null); setEditForm({}); }} className="p-1.5 rounded-lg bg-slate-50 text-slate-500 hover:bg-slate-100"><X className="h-3.5 w-3.5" /></button>
                              </div>
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-4 py-3">
                              <div className="font-medium text-slate-900">{item.employees?.name ?? "—"}</div>
                              <div className="text-xs text-slate-400">{item.employees?.employee_id} {item.employees?.position ? `· ${item.employees.position}` : ""}</div>
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs">{Number(item.basic_salary).toFixed(2)}</td>
                            <td className="px-4 py-3 text-right font-mono text-xs text-slate-500">{Number(item.overtime).toFixed(2)}</td>
                            <td className="px-4 py-3 text-right font-mono text-xs text-slate-500">
                              {Number(item.allowances).toFixed(2)}
                              {reimbAmt > 0 && (
                                <button
                                  onClick={() =>
                                    setExpandedReimbursements(isExpanded ? null : item.id)
                                  }
                                  className="block w-full text-[10px] text-indigo-600 hover:text-indigo-700 mt-0.5 underline-offset-2 hover:underline text-right"
                                  title={`${claims.length} reimbursement${claims.length === 1 ? "" : "s"}`}
                                >
                                  incl. {reimbAmt.toFixed(2)} reimb. ({claims.length})
                                </button>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs font-semibold">{Number(item.gross).toFixed(2)}</td>
                            {employeeDeductionKeys.map((d) => (
                              <td key={d.key} className="px-4 py-3 text-right font-mono text-xs text-red-500">
                                {getItemDeductionValue(item, d.key).toFixed(2)}
                              </td>
                            ))}
                            <td className="px-4 py-3 text-right font-mono text-sm font-bold text-emerald-700">{Number(item.net_pay).toFixed(2)}</td>
                            <td className="px-4 py-3">
                              <div className="flex gap-1">
                                {run.status === "draft" && (
                                  <button onClick={() => { setEditingItem(item.id); setEditForm({}); }} className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50">
                                    <Edit2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                <button onClick={() => printPayslip(item, run)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100">
                                  <Printer className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </>
                        )}
                      </tr>
                      {isExpanded && claims.length > 0 && (
                        <tr className="bg-indigo-50/30 border-b">
                          <td colSpan={colSpan + 2} className="px-4 py-3">
                            <div className="text-xs font-medium text-indigo-700 mb-2">
                              Reimbursements bundled into this payslip
                            </div>
                            <div className="space-y-1">
                              {claims.map((c) => (
                                <div
                                  key={c.id}
                                  className="flex items-center justify-between text-xs py-1 px-2 rounded bg-white border border-indigo-100"
                                >
                                  <div className="flex items-center gap-2">
                                    <code className="font-mono text-slate-500">{c.claim_number}</code>
                                    <span className="text-slate-700">{c.title}</span>
                                    {c.expense_category && (
                                      <Badge className="text-[10px] bg-slate-100 text-slate-600 border-0">
                                        {c.expense_category.replace(/_/g, " ")}
                                      </Badge>
                                    )}
                                  </div>
                                  <span className="font-mono text-slate-800 font-medium">
                                    {(c.amount_approved ?? c.amount_claimed).toFixed(2)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-700">Totals</td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-semibold">{fmtCurrency(totalGross)}</td>
                  <td colSpan={3} />
                  {employeeDeductionKeys.map((d) => (
                    <td key={d.key} className="px-4 py-3 text-right font-mono text-xs text-red-600 font-semibold">{fmtCurrency(deductionTotals[d.key] || 0)}</td>
                  ))}
                  <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">{fmtCurrency(totalNet)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
