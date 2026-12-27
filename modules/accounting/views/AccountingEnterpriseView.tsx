"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  DollarSign, TrendingUp, TrendingDown, ArrowDownLeft, ArrowUpRight,
  BookOpen, BarChart3, Clock, Plus, RefreshCw, AlertCircle, ChevronDown, ChevronRight, Landmark,
  Repeat, CreditCard, Building2, Pencil, Trash2, Save, X, Upload, FileText, Loader2,
} from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { CsvToolbar } from "@/components/ui/CsvToolbar";
import { RecurringExpensesView } from "@/modules/recurring-expenses/views/RecurringExpensesView";
import { FixedAssetsView } from "@/modules/fixed-assets/views/FixedAssetsView";
import { LoansView } from "@/modules/loans/views/LoansView";
import { BankReconciliationView } from "@/modules/accounting/views/BankReconciliationView";
import { orderOutstanding } from "@/lib/accounting/payments";

type Tab = "overview" | "pl" | "balance-sheet" | "ar-aging" | "ap-aging" | "accounts" | "journals"
  | "recurring-expenses" | "fixed-assets" | "loans" | "bank-recon";

interface AccountingSummary {
  total_inbound: number;
  total_outbound: number;
  net_cash: number;
  accounts_receivable: number;
  accounts_payable: number;
}

interface PaymentRecord {
  id: string;
  direction: string;
  source_type: string;
  source_id: string | null;
  amount: number;
  currency: string;
  method: string | null;
  reference: string | null;
  paid_at: string;
  notes: string | null;
}

interface Props {
  summary: AccountingSummary;
  recentPayments: PaymentRecord[];
  initialTab?: string;
}

const METHOD_LABELS: Record<string, string> = {
  cash: "Cash", bank_transfer: "Bank Transfer", card: "Card", cheque: "Cheque", ewallet: "E-Wallet", other: "Other",
};

const SOURCE_LABELS: Record<string, string> = {
  sales_order: "Sales order", purchase_order: "Purchase order", claim: "Claim", recurring_expense: "Recurring",
};

interface LinkableOrder {
  type: "sales_order" | "purchase_order";
  id: string;
  number: string;
  party: string;
  currency: string;
  outstanding: number;
}

/** Orders a payment can be linked to: everything except drafts and cancelled orders. */
async function fetchLinkableOrders(): Promise<LinkableOrder[]> {
  const load = async (url: string) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(url);
    return (await res.json()) as Record<string, unknown>[];
  };
  const [sales, purchases] = await Promise.all([load("/api/sales-orders"), load("/api/purchases")]);
  const toOption = (type: LinkableOrder["type"], numberKey: string, partyKey: string) => (o: Record<string, unknown>) => ({
    type,
    id: String(o.id),
    number: String(o[numberKey] ?? ""),
    party: (o[partyKey] as { name?: string } | null)?.name ?? "",
    currency: String(o.currency ?? "USD"),
    outstanding: orderOutstanding(o as unknown as Parameters<typeof orderOutstanding>[0]),
  });
  const active = (o: Record<string, unknown>) => !["draft", "cancelled"].includes(String(o.status));
  return [
    ...sales.filter(active).map(toOption("sales_order", "so_number", "contacts")),
    ...purchases.filter(active).map(toOption("purchase_order", "po_number", "suppliers")),
  ];
}

function LinkedOrderSelect({ value, orders, direction, onChange, className }: {
  value: string;
  orders: LinkableOrder[] | null;
  direction: string;
  onChange: (value: string, order: LinkableOrder | null) => void;
  className?: string;
}) {
  const groups: { type: LinkableOrder["type"]; label: string }[] = direction === "outbound"
    ? [{ type: "purchase_order", label: "Pay a purchase order" }, { type: "sales_order", label: "Refund a sales order" }]
    : [{ type: "sales_order", label: "Payment for a sales order" }, { type: "purchase_order", label: "Refund from a purchase order" }];
  const known = !value || (orders ?? []).some((o) => `${o.type}:${o.id}` === value);
  return (
    <select
      aria-label="Linked order"
      value={value}
      onChange={(e) => onChange(e.target.value, (orders ?? []).find((o) => `${o.type}:${o.id}` === e.target.value) ?? null)}
      className={className}
    >
      <option value="">{orders ? "Not linked to an order" : "Loading orders…"}</option>
      {!known && <option value={value}>Current order</option>}
      {groups.map((g) => {
        const list = (orders ?? []).filter((o) => o.type === g.type);
        return list.length === 0 ? null : (
          <optgroup key={g.type} label={g.label}>
            {list.map((o) => (
              <option key={o.id} value={`${o.type}:${o.id}`}>
                {o.number}{o.party ? ` · ${o.party}` : ""} · {o.outstanding > 0 ? `${o.currency} ${fmt(o.outstanding)} due` : "paid"}
              </option>
            ))}
          </optgroup>
        );
      })}
    </select>
  );
}

/** Turn a "type:id" choice into the fields the payments API takes. */
function linkFields(value: string) {
  const [source_type, source_id] = value ? value.split(":") : ["manual", null];
  return { source_type, source_id };
}

const ACCOUNT_TYPE_COLORS: Record<string, string> = {
  asset: "bg-blue-100 text-blue-700",
  liability: "bg-red-100 text-red-700",
  equity: "bg-purple-100 text-purple-700",
  revenue: "bg-green-100 text-green-700",
  expense: "bg-orange-100 text-orange-700",
};

const AGING_BUCKETS = ["current", "0-30", "31-60", "61-90", "90+"];

function fmt(n: number) {
  return Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function AgingTable({ type }: { type: "ar" | "ap" }) {
  const [data, setData] = useState<{
    rows: { id: string; reference: string; party: string; order_date: string; amount: number; days_outstanding: number; bucket: string }[];
    totals: { current: number; d30: number; d60: number; d90: number; over90: number; total: number };
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/accounting/aging?type=${type}`)
      .then((r) => r.json())
      .then((d) => {
        if (d && Array.isArray(d.rows)) setData(d);
        else setData({ rows: [], totals: { current: 0, d30: 0, d60: 0, d90: 0, over90: 0, total: 0 } });
      })
      .catch(() => toast.error("Failed to load aging"))
      .finally(() => setLoading(false));
  }, [type]);

  if (loading) return <div className="py-12 text-center text-slate-400 text-sm">Loading…</div>;
  if (!data) return null;

  const { rows, totals } = data;
  const label = type === "ar" ? "Accounts Receivable Aging" : "Accounts Payable Aging";
  const color = type === "ar" ? "text-blue-600" : "text-orange-600";

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
        {[
          { label: "Current", value: totals.current },
          { label: "1-30 days", value: totals.d30 },
          { label: "31-60 days", value: totals.d60 },
          { label: "61-90 days", value: totals.d90 },
          { label: "90+ days", value: totals.over90 },
        ].map((b) => (
          <Card key={b.label} className={cn("border-slate-200/80 rounded-xl", b.value > 0 && b.label !== "Current" ? "border-amber-200" : "")}>
            <CardContent className="p-3 text-center">
              <p className="text-xs text-slate-500 mb-1">{b.label}</p>
              <p className={cn("text-lg font-bold", b.value > 0 ? color : "text-slate-400")}>{fmt(b.value)}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="border-slate-200/80 rounded-2xl overflow-hidden">
        <CardHeader className="pb-3 px-5">
          <CardTitle className="text-base flex items-center gap-2">
            <Clock className="h-4 w-4 text-slate-400" />
            {label}
          </CardTitle>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
              <tr>
                <th className="px-5 py-3 text-left">Reference</th>
                <th className="px-5 py-3 text-left">{type === "ar" ? "Customer" : "Supplier"}</th>
                <th className="px-5 py-3 text-left">Date</th>
                <th className="px-5 py-3 text-right">Amount</th>
                <th className="px-5 py-3 text-right">Days</th>
                <th className="px-5 py-3 text-center">Bucket</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-400 text-sm">
                    No outstanding {type === "ar" ? "receivables" : "payables"}
                  </td>
                </tr>
              ) : rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3 font-medium text-slate-800">{r.reference}</td>
                  <td className="px-5 py-3 text-slate-600">{r.party}</td>
                  <td className="px-5 py-3 text-slate-500 text-xs">{r.order_date ? format(new Date(r.order_date), "dd MMM yyyy") : "—"}</td>
                  <td className="px-5 py-3 text-right font-semibold text-slate-800">{fmt(r.amount)}</td>
                  <td className={cn("px-5 py-3 text-right font-medium", r.days_outstanding > 90 ? "text-red-600" : r.days_outstanding > 30 ? "text-amber-600" : "text-slate-600")}>
                    {r.days_outstanding}
                  </td>
                  <td className="px-5 py-3 text-center">
                    <Badge className={cn("text-xs",
                      r.bucket === "current" ? "bg-green-100 text-green-700" :
                      r.bucket === "0-30" ? "bg-blue-100 text-blue-700" :
                      r.bucket === "31-60" ? "bg-amber-100 text-amber-700" :
                      r.bucket === "61-90" ? "bg-orange-100 text-orange-700" :
                      "bg-red-100 text-red-700"
                    )}>{r.bucket}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length > 0 && (
          <div className="border-t border-slate-100 px-5 py-3 bg-slate-50 flex justify-between text-sm">
            <span className="text-slate-500">Total Outstanding</span>
            <span className={cn("font-bold", color)}>{fmt(totals.total)}</span>
          </div>
        )}
      </Card>
    </div>
  );
}

interface PLData {
  summary: {
    total_revenue: number; cogs: number; gross_profit: number; gross_margin_pct: number;
    operating_expenses: number; payroll_expense: number; claims_expense: number; other_expenses: number;
    net_profit: number; net_margin_pct: number;
  };
  monthly: Record<string, { revenue: number; cogs: number; payroll: number; claims: number; other_expenses: number; loan_interest: number; depreciation: number; net: number }>;
  expense_breakdown: {
    payroll_net_pay: number; payroll_employer_contributions: number;
    claims_by_category: Record<string, number>;
    revenue_by_source: Record<string, number>;
    loan_interest: number; depreciation: number;
  };
}

function PLLineItem({ label, amount, color, indent = 0, bold = false, children }: {
  label: string; amount: number; color?: string; indent?: number; bold?: boolean;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const hasChildren = !!children;
  return (
    <>
      <tr
        className={cn("hover:bg-slate-50 transition-colors", hasChildren && "cursor-pointer")}
        onClick={hasChildren ? () => setOpen((p) => !p) : undefined}
      >
        <td className={cn("px-5 py-2 text-slate-700", bold && "font-semibold")} style={{ paddingLeft: `${20 + indent * 20}px` }}>
          <span className="flex items-center gap-1.5">
            {hasChildren && (open ? <ChevronDown className="h-3.5 w-3.5 text-slate-400" /> : <ChevronRight className="h-3.5 w-3.5 text-slate-400" />)}
            {label}
          </span>
        </td>
        <td className={cn("px-5 py-2 text-right font-medium tabular-nums", color ?? "text-slate-700", bold && "font-bold")}>
          {fmt(amount)}
        </td>
      </tr>
      {open && children}
    </>
  );
}

function PLSubItem({ label, amount, color }: { label: string; amount: number; color?: string }) {
  return (
    <tr className="bg-slate-50/60">
      <td className="px-5 py-1.5 text-slate-500 text-xs" style={{ paddingLeft: "60px" }}>{label}</td>
      <td className={cn("px-5 py-1.5 text-right text-xs tabular-nums", color ?? "text-slate-500")}>{fmt(amount)}</td>
    </tr>
  );
}

function PLStatement() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [data, setData] = useState<PLData | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"statement" | "monthly">("statement");
  const [filterProjectId, setFilterProjectId] = useState("");
  const [filterServiceJobId, setFilterServiceJobId] = useState("");
  const [projectOptions, setProjectOptions] = useState<{ id: string; label: string }[]>([]);
  const [sjOptions, setSjOptions] = useState<{ id: string; label: string }[]>([]);

  useEffect(() => {
    fetch("/api/projects?limit=200").then((r) => r.json()).then((d) => {
      const arr = Array.isArray(d) ? d : (d.data ?? []);
      setProjectOptions(arr.map((p: { id: string; project_number: string; title: string }) => ({ id: p.id, label: `${p.project_number} — ${p.title}` })));
    }).catch(() => {});
    fetch("/api/service-jobs").then((r) => r.json()).then((d) => {
      const arr = d.jobs ?? [];
      setSjOptions(arr.map((sj: { id: string; title: string }) => ({ id: sj.id, label: sj.title })));
    }).catch(() => {});
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({ year: String(year) });
    if (filterProjectId) params.set("project_id", filterProjectId);
    if (filterServiceJobId) params.set("service_job_id", filterServiceJobId);
    fetch(`/api/accounting/pl?${params}`)
      .then((r) => r.json())
      .then((d) => {
        if (d && d.summary) setData(d);
        else setData(null);
      })
      .catch(() => toast.error("Failed to load P&L"))
      .finally(() => setLoading(false));
  }, [year, filterProjectId, filterServiceJobId]);

  useEffect(() => { load(); }, [load]);

  if (loading) return <div className="py-12 text-center text-slate-400 text-sm">Loading P&L…</div>;
  if (!data) return null;

  const { summary, monthly, expense_breakdown } = data;
  const months = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <Label className="text-sm">Fiscal Year</Label>
          <div className="flex gap-1">
            {[year - 1, year, year + 1].map((y) => (
              <Button key={y} size="sm" variant={y === year ? "default" : "outline"}
                className={cn("rounded-lg h-8 w-16 text-sm", y === year && "bg-indigo-600")}
                onClick={() => setYear(y)}>{y}</Button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {projectOptions.length > 0 && (
            <select className="h-8 text-xs border border-slate-200 rounded-lg px-2 bg-white" value={filterProjectId}
              onChange={(e) => setFilterProjectId(e.target.value)}>
              <option value="">All Projects</option>
              {projectOptions.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          )}
          {sjOptions.length > 0 && (
            <select className="h-8 text-xs border border-slate-200 rounded-lg px-2 bg-white" value={filterServiceJobId}
              onChange={(e) => setFilterServiceJobId(e.target.value)}>
              <option value="">All Service Jobs</option>
              {sjOptions.map((sj) => <option key={sj.id} value={sj.id}>{sj.label}</option>)}
            </select>
          )}
        </div>
        <div className="flex gap-1 bg-slate-100 rounded-lg p-0.5">
          {(["statement", "monthly"] as const).map((m) => (
            <button key={m} onClick={() => setViewMode(m)}
              className={cn("px-3 py-1.5 text-xs font-medium rounded-md transition-all capitalize",
                viewMode === m ? "bg-white shadow-sm text-indigo-700" : "text-slate-500 hover:text-slate-800"
              )}>{m === "statement" ? "P&L Statement" : "Monthly Breakdown"}</button>
          ))}
        </div>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: "Revenue", value: summary.total_revenue, color: "text-green-600", bg: "bg-green-50" },
          { label: "COGS", value: summary.cogs, color: "text-orange-500", bg: "bg-orange-50" },
          { label: "Gross Profit", value: summary.gross_profit, color: summary.gross_profit >= 0 ? "text-emerald-700" : "text-red-600", bg: summary.gross_profit >= 0 ? "bg-emerald-50" : "bg-red-50", sub: `${summary.gross_margin_pct.toFixed(1)}% margin` },
          { label: "OpEx", value: summary.operating_expenses, color: "text-red-500", bg: "bg-red-50" },
          { label: "Net Profit", value: summary.net_profit, color: summary.net_profit >= 0 ? "text-indigo-700" : "text-red-600", bg: summary.net_profit >= 0 ? "bg-indigo-50" : "bg-red-50", sub: `${summary.net_margin_pct.toFixed(1)}% margin` },
        ].map((kpi) => (
          <Card key={kpi.label} className="border-slate-200/80 rounded-xl">
            <CardContent className="p-3">
              <div className={cn("inline-flex p-1.5 rounded-lg mb-1.5", kpi.bg)}>
                <DollarSign className={cn("h-3.5 w-3.5", kpi.color)} />
              </div>
              <p className={cn("text-lg font-bold", kpi.color)}>{fmt(kpi.value)}</p>
              <p className="text-[11px] text-slate-500">{kpi.label} {kpi.sub && <span className="text-slate-400">· {kpi.sub}</span>}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {viewMode === "statement" && (
        <Card className="border-slate-200/80 rounded-2xl overflow-hidden">
          <CardHeader className="pb-2 px-5">
            <CardTitle className="text-base">Profit & Loss Statement — {year}</CardTitle>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
                <tr>
                  <th className="px-5 py-2.5 text-left">Account</th>
                  <th className="px-5 py-2.5 text-right w-40">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/70">
                {/* Revenue section */}
                <tr className="bg-green-50/40"><td colSpan={2} className="px-5 py-2 text-xs font-bold uppercase text-green-700 tracking-wider">Revenue</td></tr>
                <PLLineItem label="Sales Revenue" amount={summary.total_revenue} color="text-green-600">
                  {Object.entries(expense_breakdown.revenue_by_source ?? {}).map(([src, amt]) => (
                    <PLSubItem key={src} label={src.replace(/_/g, " ")} amount={amt} color="text-green-600" />
                  ))}
                </PLLineItem>

                {/* COGS */}
                <tr className="bg-orange-50/40"><td colSpan={2} className="px-5 py-2 text-xs font-bold uppercase text-orange-700 tracking-wider">Cost of Goods Sold</td></tr>
                <PLLineItem label="Purchase Orders (Received)" amount={summary.cogs} color="text-orange-600" />

                {/* Gross Profit */}
                <tr className="bg-slate-100/80 border-t-2 border-slate-300">
                  <td className="px-5 py-2.5 font-bold text-slate-800">Gross Profit</td>
                  <td className={cn("px-5 py-2.5 text-right font-bold text-lg tabular-nums", summary.gross_profit >= 0 ? "text-emerald-700" : "text-red-600")}>{fmt(summary.gross_profit)}</td>
                </tr>

                {/* Operating Expenses */}
                <tr className="bg-red-50/40"><td colSpan={2} className="px-5 py-2 text-xs font-bold uppercase text-red-700 tracking-wider">Operating Expenses</td></tr>

                <PLLineItem label="Payroll" amount={summary.payroll_expense} color="text-red-500">
                  <PLSubItem label="Net Salaries" amount={expense_breakdown.payroll_net_pay} color="text-red-500" />
                  <PLSubItem label="Employer Contributions (EPF/SOCSO/EIS)" amount={expense_breakdown.payroll_employer_contributions} color="text-red-500" />
                </PLLineItem>

                <PLLineItem label="Expense Claims" amount={summary.claims_expense} color="text-red-500">
                  {Object.entries(expense_breakdown.claims_by_category ?? {}).map(([cat, amt]) => (
                    <PLSubItem key={cat} label={cat.replace(/_/g, " ")} amount={amt} color="text-red-500" />
                  ))}
                </PLLineItem>

                <PLLineItem label="Other Operating Expenses" amount={summary.other_expenses} color="text-red-500" />

                {(expense_breakdown.loan_interest ?? 0) > 0 && (
                  <PLLineItem label="Loan Interest" amount={expense_breakdown.loan_interest} color="text-red-500" />
                )}

                {(expense_breakdown.depreciation ?? 0) > 0 && (
                  <PLLineItem label="Depreciation" amount={expense_breakdown.depreciation} color="text-red-500" />
                )}

                {/* Total OpEx */}
                <tr className="bg-slate-50 border-t border-slate-200">
                  <td className="px-5 py-2 text-slate-600 font-semibold" style={{ paddingLeft: "20px" }}>Total Operating Expenses</td>
                  <td className="px-5 py-2 text-right font-semibold text-red-500 tabular-nums">{fmt(summary.operating_expenses)}</td>
                </tr>

                {/* Net Profit */}
                <tr className="bg-slate-100/80 border-t-2 border-slate-300">
                  <td className="px-5 py-3 font-bold text-slate-800 text-base">Net Profit / (Loss)</td>
                  <td className={cn("px-5 py-3 text-right font-bold text-xl tabular-nums", summary.net_profit >= 0 ? "text-emerald-700" : "text-red-600")}>{fmt(summary.net_profit)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {viewMode === "monthly" && (
        <Card className="border-slate-200/80 rounded-2xl overflow-hidden">
          <CardHeader className="pb-2 px-5">
            <CardTitle className="text-base">Monthly Account Breakdown — {year}</CardTitle>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wide">
                <tr>
                  <th className="px-3 py-2.5 text-left sticky left-0 bg-slate-50 z-10 min-w-[140px]">Account</th>
                  {months.map((_, i) => (
                    <th key={i} className="px-2 py-2.5 text-right min-w-[80px]">{monthNames[i]}</th>
                  ))}
                  <th className="px-3 py-2.5 text-right min-w-[100px] bg-slate-100">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/70">
                {/* Revenue row */}
                <tr className="bg-green-50/30 hover:bg-green-50/60">
                  <td className="px-3 py-2 font-semibold text-green-700 sticky left-0 bg-green-50/30">Revenue</td>
                  {months.map((m) => (
                    <td key={m} className="px-2 py-2 text-right text-green-600 font-medium tabular-nums">
                      {monthly[m]?.revenue ? fmt(monthly[m].revenue) : "—"}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right font-bold text-green-700 bg-green-50/60 tabular-nums">{fmt(summary.total_revenue)}</td>
                </tr>

                {/* COGS row */}
                <tr className="bg-orange-50/20 hover:bg-orange-50/40">
                  <td className="px-3 py-2 font-semibold text-orange-600 sticky left-0 bg-orange-50/20">COGS</td>
                  {months.map((m) => (
                    <td key={m} className="px-2 py-2 text-right text-orange-500 tabular-nums">
                      {monthly[m]?.cogs > 0 ? fmt(monthly[m].cogs) : "—"}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right font-bold text-orange-600 bg-orange-50/40 tabular-nums">{fmt(summary.cogs)}</td>
                </tr>

                {/* Gross Profit row */}
                <tr className="bg-slate-100/60 border-t border-slate-200">
                  <td className="px-3 py-2 font-bold text-slate-800 sticky left-0 bg-slate-100/60">Gross Profit</td>
                  {months.map((m) => {
                    const gp = (monthly[m]?.revenue ?? 0) - (monthly[m]?.cogs ?? 0);
                    return (
                      <td key={m} className={cn("px-2 py-2 text-right font-semibold tabular-nums", gp >= 0 ? "text-emerald-700" : "text-red-600")}>
                        {gp !== 0 ? fmt(gp) : "—"}
                      </td>
                    );
                  })}
                  <td className={cn("px-3 py-2 text-right font-bold tabular-nums bg-slate-100/80", summary.gross_profit >= 0 ? "text-emerald-700" : "text-red-600")}>{fmt(summary.gross_profit)}</td>
                </tr>

                {/* Payroll row */}
                <tr className="hover:bg-red-50/30">
                  <td className="px-3 py-2 text-red-500 sticky left-0 bg-white pl-5">Payroll</td>
                  {months.map((m) => (
                    <td key={m} className="px-2 py-2 text-right text-red-400 tabular-nums">
                      {monthly[m]?.payroll > 0 ? fmt(monthly[m].payroll) : "—"}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right font-semibold text-red-500 bg-red-50/30 tabular-nums">{fmt(summary.payroll_expense)}</td>
                </tr>

                {/* Claims row */}
                <tr className="hover:bg-red-50/30">
                  <td className="px-3 py-2 text-red-500 sticky left-0 bg-white pl-5">Expense Claims</td>
                  {months.map((m) => (
                    <td key={m} className="px-2 py-2 text-right text-red-400 tabular-nums">
                      {monthly[m]?.claims ? fmt(monthly[m].claims) : "—"}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right font-semibold text-red-500 bg-red-50/30 tabular-nums">{fmt(summary.claims_expense)}</td>
                </tr>

                {/* Other Expenses row */}
                <tr className="hover:bg-red-50/30">
                  <td className="px-3 py-2 text-red-500 sticky left-0 bg-white pl-5">Other Expenses</td>
                  {months.map((m) => (
                    <td key={m} className="px-2 py-2 text-right text-red-400 tabular-nums">
                      {monthly[m]?.other_expenses > 0 ? fmt(monthly[m].other_expenses) : "—"}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right font-semibold text-red-500 bg-red-50/30 tabular-nums">{fmt(summary.other_expenses)}</td>
                </tr>

                {/* Loan Interest row */}
                <tr className="hover:bg-red-50/30">
                  <td className="px-3 py-2 text-red-500 sticky left-0 bg-white pl-5">Loan Interest</td>
                  {months.map((m) => (
                    <td key={m} className="px-2 py-2 text-right text-red-400 tabular-nums">
                      {monthly[m]?.loan_interest > 0 ? fmt(monthly[m].loan_interest) : "—"}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right font-semibold text-red-500 bg-red-50/30 tabular-nums">{fmt(expense_breakdown.loan_interest ?? 0)}</td>
                </tr>

                {/* Depreciation row */}
                <tr className="hover:bg-red-50/30">
                  <td className="px-3 py-2 text-red-500 sticky left-0 bg-white pl-5">Depreciation</td>
                  {months.map((m) => (
                    <td key={m} className="px-2 py-2 text-right text-red-400 tabular-nums">
                      {monthly[m]?.depreciation > 0 ? fmt(monthly[m].depreciation) : "—"}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right font-semibold text-red-500 bg-red-50/30 tabular-nums">{fmt(expense_breakdown.depreciation ?? 0)}</td>
                </tr>

                {/* Total OpEx row */}
                <tr className="bg-red-50/20 border-t border-slate-200">
                  <td className="px-3 py-2 font-semibold text-red-600 sticky left-0 bg-red-50/20">Total OpEx</td>
                  {months.map((m) => {
                    const opex = (monthly[m]?.payroll ?? 0) + (monthly[m]?.claims ?? 0) + (monthly[m]?.other_expenses ?? 0) + (monthly[m]?.loan_interest ?? 0) + (monthly[m]?.depreciation ?? 0);
                    return (
                      <td key={m} className="px-2 py-2 text-right font-medium text-red-500 tabular-nums">
                        {opex > 0 ? fmt(opex) : "—"}
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 text-right font-bold text-red-600 bg-red-50/40 tabular-nums">{fmt(summary.operating_expenses)}</td>
                </tr>

                {/* Net Profit row */}
                <tr className="bg-slate-100/80 border-t-2 border-slate-300">
                  <td className="px-3 py-2.5 font-bold text-slate-800 sticky left-0 bg-slate-100/80">Net Profit</td>
                  {months.map((m) => {
                    const d = monthly[m];
                    const net = d?.net ?? 0;
                    return (
                      <td key={m} className={cn("px-2 py-2.5 text-right font-bold tabular-nums", net > 0 ? "text-emerald-700" : net < 0 ? "text-red-600" : "text-slate-400")}>
                        {net !== 0 ? fmt(net) : "—"}
                      </td>
                    );
                  })}
                  <td className={cn("px-3 py-2.5 text-right font-bold text-base tabular-nums bg-slate-100/80", summary.net_profit >= 0 ? "text-emerald-700" : "text-red-600")}>{fmt(summary.net_profit)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

function BalanceSheet() {
  const [data, setData] = useState<{
    as_of: string;
    assets: { cash: number; accounts_receivable: number; inventory: number; fixed_assets_gross: number; fixed_assets_depreciation: number; fixed_assets_net: number; total: number };
    liabilities: { accounts_payable: number; payroll_payable: number; claims_payable: number; loans_outstanding: number; total: number };
    equity: { retained_earnings: number; total: number };
    total_liabilities_and_equity: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/accounting/balance-sheet")
      .then((r) => r.json())
      .then((d) => { if (d && d.assets) setData(d); })
      .catch(() => toast.error("Failed to load balance sheet"))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="py-12 text-center text-slate-400 text-sm">Loading balance sheet…</div>;
  if (!data) return <div className="py-12 text-center text-slate-400 text-sm">No data available</div>;

  const sections = [
    {
      title: "Assets",
      color: "text-blue-700",
      bg: "bg-blue-50/40",
      headerBg: "bg-blue-50",
      items: [
        { label: "Cash & Cash Equivalents", value: data.assets.cash },
        { label: "Accounts Receivable", value: data.assets.accounts_receivable },
        { label: "Inventory", value: data.assets.inventory },
        { label: "Fixed Assets (Gross)", value: data.assets.fixed_assets_gross },
        { label: "Less: Accumulated Depreciation", value: -data.assets.fixed_assets_depreciation },
        { label: "Fixed Assets (Net)", value: data.assets.fixed_assets_net },
      ],
      total: data.assets.total,
    },
    {
      title: "Liabilities",
      color: "text-red-700",
      bg: "bg-red-50/40",
      headerBg: "bg-red-50",
      items: [
        { label: "Accounts Payable", value: data.liabilities.accounts_payable },
        { label: "Payroll Payable", value: data.liabilities.payroll_payable },
        { label: "Claims Payable", value: data.liabilities.claims_payable },
        { label: "Loans Outstanding", value: data.liabilities.loans_outstanding },
      ],
      total: data.liabilities.total,
    },
    {
      title: "Equity",
      color: "text-purple-700",
      bg: "bg-purple-50/40",
      headerBg: "bg-purple-50",
      items: [
        { label: "Retained Earnings", value: data.equity.retained_earnings },
      ],
      total: data.equity.total,
    },
  ];

  const balanced = Math.abs(data.assets.total - data.total_liabilities_and_equity) < 0.01;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 text-sm text-slate-500">
        <Landmark className="h-4 w-4" />
        As of <span className="font-medium text-slate-700">{data.as_of ? format(new Date(data.as_of + "T00:00:00"), "dd MMM yyyy") : "Today"}</span>
        {balanced && <Badge className="bg-green-100 text-green-700 text-xs">Balanced</Badge>}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {sections.map((s) => (
          <Card key={s.title} className="border-slate-200/80 rounded-2xl overflow-hidden">
            <div className={cn("px-4 py-3", s.headerBg)}>
              <h3 className={cn("text-sm font-bold uppercase tracking-wider", s.color)}>{s.title}</h3>
            </div>
            <CardContent className="p-0">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-slate-100">
                  {s.items.map((item) => (
                    <tr key={item.label} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 text-slate-600">{item.label}</td>
                      <td className={cn("px-4 py-2.5 text-right font-medium tabular-nums", s.color)}>{fmt(item.value)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className={cn("border-t-2 border-slate-200", s.bg)}>
                    <td className={cn("px-4 py-3 font-bold", s.color)}>Total {s.title}</td>
                    <td className={cn("px-4 py-3 text-right font-bold text-lg tabular-nums", s.color)}>{fmt(s.total)}</td>
                  </tr>
                </tfoot>
              </table>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Accounting equation */}
      <Card className="border-slate-200/80 rounded-xl">
        <CardContent className="p-4">
          <div className="flex items-center justify-center gap-3 text-sm flex-wrap">
            <div className="text-center">
              <p className="text-xs text-slate-400 mb-0.5">Total Assets</p>
              <p className="text-lg font-bold text-blue-700 tabular-nums">{fmt(data.assets.total)}</p>
            </div>
            <span className="text-slate-400 text-xl">=</span>
            <div className="text-center">
              <p className="text-xs text-slate-400 mb-0.5">Total Liabilities</p>
              <p className="text-lg font-bold text-red-600 tabular-nums">{fmt(data.liabilities.total)}</p>
            </div>
            <span className="text-slate-400 text-xl">+</span>
            <div className="text-center">
              <p className="text-xs text-slate-400 mb-0.5">Total Equity</p>
              <p className="text-lg font-bold text-purple-700 tabular-nums">{fmt(data.equity.total)}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ChartOfAccounts() {
  const [accounts, setAccounts] = useState<{
    id: string; code: string; name: string; type: string; sub_type: string | null; description: string | null; is_active: boolean;
  }[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [newAcc, setNewAcc] = useState({ code: "", name: "", type: "asset", sub_type: "", description: "" });
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<string>("all");
  const [editAccId, setEditAccId] = useState<string | null>(null);
  const [editAcc, setEditAcc] = useState({ code: "", name: "", type: "", sub_type: "", description: "" });
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    fetch("/api/accounting/accounts")
      .then((r) => r.json())
      .then((data) => setAccounts(Array.isArray(data) ? data : []))
      .catch(() => toast.error("Failed to load accounts"))
      .finally(() => setLoading(false));
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newAcc.code || !newAcc.name) { toast.error("Code and name required"); return; }
    setSaving(true);
    const res = await fetch("/api/accounting/accounts", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(newAcc),
    });
    setSaving(false);
    if (!res.ok) { toast.error("Failed"); return; }
    const created = await res.json();
    setAccounts((prev) => [...prev, created].sort((a, b) => a.code.localeCompare(b.code)));
    setNewAcc({ code: "", name: "", type: "asset", sub_type: "", description: "" });
    setAddOpen(false);
    toast.success("Account added");
  }

  function startEditAccount(a: typeof accounts[0]) {
    setEditAcc({ code: a.code, name: a.name, type: a.type, sub_type: a.sub_type ?? "", description: a.description ?? "" });
    setEditAccId(a.id);
  }

  async function saveEditAccount() {
    if (!editAccId || !editAcc.code || !editAcc.name) { toast.error("Code and name required"); return; }
    setSavingEdit(true);
    const res = await fetch(`/api/accounting/accounts/${editAccId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(editAcc),
    });
    if (res.ok) {
      const updated = await res.json();
      setAccounts((prev) => prev.map((a) => a.id === editAccId ? updated : a));
      setEditAccId(null);
      toast.success("Account updated");
    } else { toast.error("Failed to save"); }
    setSavingEdit(false);
  }

  async function deleteAccount(id: string) {
    if (!confirm("Delete this account? This may fail if journal entries reference it.")) return;
    const res = await fetch(`/api/accounting/accounts/${id}`, { method: "DELETE" });
    if (res.ok) { setAccounts((prev) => prev.filter((a) => a.id !== id)); toast.success("Deleted"); }
    else toast.error("Cannot delete — account may be in use");
  }

  const filtered = filter === "all" ? accounts : accounts.filter((a) => a.type === filter);
  const grouped = Object.entries(
    filtered.reduce((g, a) => {
      const key = a.type;
      if (!g[key]) g[key] = [];
      g[key].push(a);
      return g;
    }, {} as Record<string, typeof accounts>)
  );

  if (loading) return <div className="py-12 text-center text-slate-400 text-sm">Loading chart of accounts…</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex gap-1 flex-wrap">
          {["all", "asset", "liability", "equity", "revenue", "expense"].map((t) => (
            <Button key={t} size="sm" variant={filter === t ? "default" : "outline"}
              className={cn("rounded-lg h-8 capitalize", filter === t && "bg-indigo-600")}
              onClick={() => setFilter(t)}>
              {t}
            </Button>
          ))}
        </div>
        <Button size="sm" className="rounded-xl bg-indigo-600 hover:bg-indigo-700 ml-auto gap-1"
          onClick={() => setAddOpen((p) => !p)}>
          <Plus className="h-4 w-4" />Add Account
        </Button>
      </div>

      {addOpen && (
        <Card className="border-indigo-200 bg-indigo-50/40 rounded-xl">
          <CardContent className="p-4">
            <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <Label className="text-xs mb-1 block">Code *</Label>
                <Input value={newAcc.code} onChange={(e) => setNewAcc((p) => ({ ...p, code: e.target.value }))}
                  placeholder="e.g. 1001" className="h-9 rounded-lg" required />
              </div>
              <div>
                <Label className="text-xs mb-1 block">Name *</Label>
                <Input value={newAcc.name} onChange={(e) => setNewAcc((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Account name" className="h-9 rounded-lg" required />
              </div>
              <div>
                <Label className="text-xs mb-1 block">Type *</Label>
                <select value={newAcc.type} onChange={(e) => setNewAcc((p) => ({ ...p, type: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                  {["asset","liability","equity","revenue","expense"].map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <Label className="text-xs mb-1 block">Description</Label>
                <Input value={newAcc.description} onChange={(e) => setNewAcc((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Optional" className="h-9 rounded-lg" />
              </div>
              <div className="col-span-2 md:col-span-4 flex gap-2 justify-end">
                <Button type="button" variant="outline" size="sm" className="rounded-lg" onClick={() => setAddOpen(false)}>Cancel</Button>
                <Button type="submit" size="sm" className="rounded-lg bg-indigo-600 hover:bg-indigo-700" disabled={saving}>
                  {saving ? "Saving…" : "Add Account"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {grouped.map(([type, accs]) => (
        <Card key={type} className="border-slate-200/80 rounded-2xl overflow-hidden">
          <CardHeader className="py-3 px-5 bg-slate-50">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm capitalize font-semibold text-slate-700 flex items-center gap-2">
                <Badge className={`text-xs ${ACCOUNT_TYPE_COLORS[type] ?? ""}`}>{type}</Badge>
                {accs.length} accounts
              </CardTitle>
            </div>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-no-scroll>
              <thead className="text-slate-400 text-xs uppercase tracking-wide border-b border-slate-100">
                <tr>
                  <th className="px-5 py-2.5 text-left w-24">Code</th>
                  <th className="px-5 py-2.5 text-left">Name</th>
                  <th className="px-5 py-2.5 text-left">Sub-Type</th>
                  <th className="px-5 py-2.5 text-left">Description</th>
                  <th className="px-5 py-2.5 text-right w-20">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {accs.map((a) => {
                  const isEditing = editAccId === a.id;
                  if (isEditing) {
                    return (
                      <tr key={a.id} className="bg-indigo-50/30">
                        <td className="px-5 py-2 pr-2"><Input value={editAcc.code} onChange={(e) => setEditAcc((p) => ({ ...p, code: e.target.value }))} className="h-8 text-xs font-mono" /></td>
                        <td className="px-2 py-2"><Input value={editAcc.name} onChange={(e) => setEditAcc((p) => ({ ...p, name: e.target.value }))} className="h-8 text-xs" /></td>
                        <td className="px-2 py-2"><Input value={editAcc.sub_type} onChange={(e) => setEditAcc((p) => ({ ...p, sub_type: e.target.value }))} className="h-8 text-xs" placeholder="e.g. current_asset" /></td>
                        <td className="px-2 py-2"><Input value={editAcc.description} onChange={(e) => setEditAcc((p) => ({ ...p, description: e.target.value }))} className="h-8 text-xs" /></td>
                        <td className="px-5 py-2 text-right">
                          <div className="flex gap-1 justify-end">
                            <button onClick={saveEditAccount} disabled={savingEdit} className="p-1 rounded text-green-600 hover:bg-green-50"><Save className="h-3.5 w-3.5" /></button>
                            <button onClick={() => setEditAccId(null)} className="p-1 rounded text-slate-400 hover:bg-slate-100"><X className="h-3.5 w-3.5" /></button>
                          </div>
                        </td>
                      </tr>
                    );
                  }
                  return (
                    <tr key={a.id} className="hover:bg-slate-50 group">
                      <td className="px-5 py-2.5 font-mono text-xs text-slate-500 font-medium">{a.code}</td>
                      <td className="px-5 py-2.5 font-medium text-slate-800">{a.name}</td>
                      <td className="px-5 py-2.5 text-slate-400 text-xs">{a.sub_type?.replace("_", " ") ?? "—"}</td>
                      <td className="px-5 py-2.5 text-slate-400 text-xs truncate max-w-xs">{a.description ?? "—"}</td>
                      <td className="px-5 py-2.5 text-right">
                        <div className="flex gap-1 justify-end opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => startEditAccount(a)} className="p-1 rounded text-slate-400 hover:text-indigo-600 hover:bg-indigo-50"><Pencil className="h-3.5 w-3.5" /></button>
                          <button onClick={() => deleteAccount(a.id)} className="p-1 rounded text-slate-400 hover:text-red-500 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ))}
    </div>
  );
}

function JournalEntries() {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const [entries, setEntries] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<{ id: string; code: string; name: string; type: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const emptyLine = { account_id: "", description: "", debit: "", credit: "" };
  const [newEntry, setNewEntry] = useState({ entry_number: "", entry_date: format(new Date(), "yyyy-MM-dd"), description: "", notes: "" });
  const [newLines, setNewLines] = useState([{ ...emptyLine }, { ...emptyLine }]);
  const [editEntry, setEditEntry] = useState({ entry_date: "", description: "", notes: "" });
  const [editLines, setEditLines] = useState<typeof newLines>([]);

  useEffect(() => {
    Promise.all([
      fetch("/api/accounting/journals").then((r) => r.json()),
      fetch("/api/accounting/accounts").then((r) => r.json()),
    ]).then(([j, a]) => {
      setEntries(Array.isArray(j) ? j : []);
      setAccounts(Array.isArray(a) ? a : []);
    }).catch(() => toast.error("Failed to load data"))
      .finally(() => setLoading(false));
  }, []);

  const totalDebit = (lines: typeof newLines) => lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
  const totalCredit = (lines: typeof newLines) => lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);

  async function handleCreateJournal(e: React.FormEvent) {
    e.preventDefault();
    if (!newEntry.entry_number || !newEntry.description) { toast.error("Entry number and description required"); return; }
    const validLines = newLines.filter((l) => l.account_id && (Number(l.debit) > 0 || Number(l.credit) > 0));
    if (validLines.length < 2) { toast.error("At least 2 lines required"); return; }
    if (Math.abs(totalDebit(validLines) - totalCredit(validLines)) > 0.01) { toast.error("Debits must equal credits"); return; }
    setSaving(true);
    const res = await fetch("/api/accounting/journals", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...newEntry, lines: validLines.map((l) => ({ ...l, debit: Number(l.debit) || 0, credit: Number(l.credit) || 0 })) }),
    });
    if (res.ok) {
      const created = await res.json();
      setEntries((prev) => [created, ...prev]);
      setNewEntry({ entry_number: "", entry_date: format(new Date(), "yyyy-MM-dd"), description: "", notes: "" });
      setNewLines([{ ...emptyLine }, { ...emptyLine }]);
      setShowNew(false);
      toast.success("Journal entry created");
    } else { toast.error("Failed to create"); }
    setSaving(false);
  }

  function startEdit(entry: any) {
    setEditEntry({ entry_date: entry.entry_date ?? "", description: entry.description, notes: entry.notes ?? "" });
    setEditLines((entry.journal_entry_lines ?? []).map((l: any) => ({
      account_id: l.account_id ?? l.accounts?.id ?? "", description: l.description ?? "",
      debit: String(Number(l.debit) || ""), credit: String(Number(l.credit) || ""),
    })));
    setEditingId(entry.id);
    setExpanded(entry.id);
  }

  async function handleSaveEdit() {
    if (!editingId) return;
    const validLines = editLines.filter((l) => l.account_id && (Number(l.debit) > 0 || Number(l.credit) > 0));
    if (validLines.length < 2) { toast.error("At least 2 lines required"); return; }
    if (Math.abs(totalDebit(validLines) - totalCredit(validLines)) > 0.01) { toast.error("Debits must equal credits"); return; }
    setSaving(true);
    const res = await fetch(`/api/accounting/journals/${editingId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...editEntry, lines: validLines.map((l) => ({ ...l, debit: Number(l.debit) || 0, credit: Number(l.credit) || 0 })) }),
    });
    if (res.ok) {
      const updated = await res.json();
      setEntries((prev) => prev.map((e) => e.id === editingId ? updated : e));
      setEditingId(null);
      toast.success("Journal entry updated");
    } else { toast.error("Failed to save"); }
    setSaving(false);
  }

  async function handleDeleteJournal(id: string) {
    if (!confirm("Delete this journal entry and all its lines?")) return;
    const res = await fetch(`/api/accounting/journals/${id}`, { method: "DELETE" });
    if (res.ok) { setEntries((prev) => prev.filter((e) => e.id !== id)); toast.success("Deleted"); }
    else toast.error("Failed to delete");
  }

  function renderLineEditor(lines: typeof newLines, setLines: (fn: (prev: typeof newLines) => typeof newLines) => void) {
    const dr = totalDebit(lines);
    const cr = totalCredit(lines);
    const balanced = Math.abs(dr - cr) <= 0.01 && dr > 0;
    return (
      <div className="space-y-2">
        <table className="w-full text-xs">
          <thead className="text-slate-400 uppercase tracking-wide">
            <tr><th className="py-1 text-left">Account</th><th className="py-1 text-left">Description</th><th className="py-1 text-right w-28">Debit</th><th className="py-1 text-right w-28">Credit</th><th className="w-8" /></tr>
          </thead>
          <tbody>
            {lines.map((line, i) => (
              <tr key={i}>
                <td className="py-1 pr-2">
                  <select value={line.account_id} onChange={(e) => setLines((p) => p.map((l, j) => j === i ? { ...l, account_id: e.target.value } : l))}
                    className="w-full h-8 text-xs border border-slate-200 rounded-lg px-2 bg-white">
                    <option value="">Select account</option>
                    {accounts.map((a) => <option key={a.id} value={a.id}>{a.code} — {a.name}</option>)}
                  </select>
                </td>
                <td className="py-1 pr-2">
                  <Input value={line.description} onChange={(e) => setLines((p) => p.map((l, j) => j === i ? { ...l, description: e.target.value } : l))}
                    className="h-8 text-xs" placeholder="Line description" />
                </td>
                <td className="py-1 pr-2">
                  <Input type="number" min="0" step="0.01" value={line.debit}
                    onChange={(e) => setLines((p) => p.map((l, j) => j === i ? { ...l, debit: e.target.value, credit: e.target.value ? "" : l.credit } : l))}
                    className="h-8 text-xs text-right" placeholder="0.00" />
                </td>
                <td className="py-1 pr-2">
                  <Input type="number" min="0" step="0.01" value={line.credit}
                    onChange={(e) => setLines((p) => p.map((l, j) => j === i ? { ...l, credit: e.target.value, debit: e.target.value ? "" : l.debit } : l))}
                    className="h-8 text-xs text-right" placeholder="0.00" />
                </td>
                <td className="py-1">
                  {lines.length > 2 && (
                    <button onClick={() => setLines((p) => p.filter((_, j) => j !== i))} className="text-slate-300 hover:text-red-500 text-xs">✕</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-slate-200">
              <td colSpan={2} className="py-1.5 text-right text-xs font-medium text-slate-500">
                Totals
                <span className={cn("ml-3 px-2 py-0.5 rounded text-[10px]", balanced ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700")}>
                  {balanced ? "Balanced ✓" : "Unbalanced"}
                </span>
              </td>
              <td className="py-1.5 text-right text-xs font-bold text-green-600">{fmt(dr)}</td>
              <td className="py-1.5 text-right text-xs font-bold text-red-500">{fmt(cr)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
        <Button type="button" variant="outline" size="sm" className="h-7 text-xs rounded-lg"
          onClick={() => setLines((p) => [...p, { ...emptyLine }])}>
          <Plus className="h-3 w-3 mr-1" /> Add Line
        </Button>
      </div>
    );
  }

  if (loading) return <div className="py-12 text-center text-slate-400 text-sm">Loading journal entries…</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-slate-800 flex items-center gap-2"><BookOpen className="h-4 w-4 text-indigo-600" /> Journal Entries</h3>
        <Button size="sm" className="rounded-xl bg-indigo-600 hover:bg-indigo-700 gap-1" onClick={() => setShowNew((p) => !p)}>
          {showNew ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}{showNew ? "Cancel" : "New Entry"}
        </Button>
      </div>

      {showNew && (
        <Card className="border-indigo-200 bg-indigo-50/30 rounded-xl">
          <CardContent className="p-5">
            <form onSubmit={handleCreateJournal} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                <div><Label className="text-xs">Entry # *</Label><Input value={newEntry.entry_number} onChange={(e) => setNewEntry((p) => ({ ...p, entry_number: e.target.value }))} className="h-9 rounded-lg" required /></div>
                <div><Label className="text-xs">Date *</Label><Input type="date" value={newEntry.entry_date} onChange={(e) => setNewEntry((p) => ({ ...p, entry_date: e.target.value }))} className="h-9 rounded-lg" required /></div>
                <div className="col-span-2"><Label className="text-xs">Description *</Label><Input value={newEntry.description} onChange={(e) => setNewEntry((p) => ({ ...p, description: e.target.value }))} className="h-9 rounded-lg" required /></div>
              </div>
              {renderLineEditor(newLines, setNewLines)}
              <div className="flex gap-2 justify-end">
                <Button type="button" variant="outline" size="sm" className="rounded-lg" onClick={() => setShowNew(false)}>Cancel</Button>
                <Button type="submit" size="sm" className="rounded-lg bg-indigo-600 hover:bg-indigo-700" disabled={saving}>{saving ? "Creating…" : "Create Entry"}</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card className="border-slate-200/80 rounded-2xl overflow-hidden">
        {entries.length === 0 ? (
          <div className="px-5 py-12 text-center text-slate-400 text-sm">
            <BookOpen className="h-8 w-8 mx-auto mb-2 opacity-25" />
            No journal entries yet — click &quot;New Entry&quot; to create one manually, or they are generated automatically from SO/PO transitions
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {entries.map((entry: any) => {
              const isEditing = editingId === entry.id;
              return (
                <div key={entry.id} className={cn("transition-colors", isEditing ? "bg-indigo-50/30" : "hover:bg-slate-50")}>
                  <div className="w-full px-5 py-3 flex items-center justify-between text-left">
                    <button className="flex items-center gap-4 flex-1 min-w-0" onClick={() => !isEditing && setExpanded((p) => p === entry.id ? null : entry.id)}>
                      <span className="font-mono text-xs text-slate-500 w-24 shrink-0">{entry.entry_number}</span>
                      <span className="text-xs text-slate-400 w-24 shrink-0">{entry.entry_date ? format(new Date(entry.entry_date), "dd MMM yyyy") : "—"}</span>
                      <span className="text-sm font-medium text-slate-800 truncate">{entry.description}</span>
                      {entry.source_type && <Badge className="text-xs bg-slate-100 text-slate-600">{entry.source_type.replace("_", " ")}</Badge>}
                    </button>
                    <div className="flex items-center gap-3 text-sm shrink-0">
                      <span className="text-green-600 font-medium text-xs">DR {fmt(entry.total_debit)}</span>
                      <span className="text-red-500 font-medium text-xs">CR {fmt(entry.total_credit)}</span>
                      {!isEditing && (
                        <div className="flex gap-1 ml-2">
                          <button onClick={() => startEdit(entry)} className="p-1 rounded text-slate-400 hover:text-indigo-600 hover:bg-indigo-50" title="Edit"><Pencil className="h-3.5 w-3.5" /></button>
                          <button onClick={() => handleDeleteJournal(entry.id)} className="p-1 rounded text-slate-400 hover:text-red-500 hover:bg-red-50" title="Delete"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      )}
                      {isEditing && (
                        <div className="flex gap-1 ml-2">
                          <Button size="sm" className="h-7 gap-1 text-xs" onClick={handleSaveEdit} disabled={saving}><Save className="h-3 w-3" /> Save</Button>
                          <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setEditingId(null)} disabled={saving}><X className="h-3 w-3" /> Cancel</Button>
                        </div>
                      )}
                    </div>
                  </div>
                  {expanded === entry.id && !isEditing && (
                    <div className="px-5 pb-3 bg-slate-50/50">
                      <table className="w-full text-xs">
                        <thead className="text-slate-400 uppercase tracking-wide">
                          <tr><th className="py-1.5 text-left">Account</th><th className="py-1.5 text-left">Description</th><th className="py-1.5 text-right w-28">Debit</th><th className="py-1.5 text-right w-28">Credit</th></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(entry.journal_entry_lines ?? []).map((line: any) => (
                            <tr key={line.id}>
                              <td className="py-1.5 font-medium text-slate-700">{line.accounts?.code} — {line.accounts?.name}</td>
                              <td className="py-1.5 text-slate-400">{line.description ?? "—"}</td>
                              <td className="py-1.5 text-right text-green-600">{Number(line.debit) > 0 ? fmt(line.debit) : "—"}</td>
                              <td className="py-1.5 text-right text-red-500">{Number(line.credit) > 0 ? fmt(line.credit) : "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {isEditing && (
                    <div className="px-5 pb-4 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div><Label className="text-xs">Date</Label><Input type="date" value={editEntry.entry_date} onChange={(e) => setEditEntry((p) => ({ ...p, entry_date: e.target.value }))} className="h-8 text-xs" /></div>
                        <div className="col-span-2"><Label className="text-xs">Description</Label><Input value={editEntry.description} onChange={(e) => setEditEntry((p) => ({ ...p, description: e.target.value }))} className="h-8 text-xs" /></div>
                      </div>
                      {renderLineEditor(editLines, setEditLines)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}

export function AccountingEnterpriseView({ summary, recentPayments, initialTab }: Props) {
  const validTabs: Tab[] = ["overview", "pl", "balance-sheet", "ar-aging", "ap-aging", "accounts", "journals", "recurring-expenses", "fixed-assets", "loans", "bank-recon"];
  const [tab, setTab] = useState<Tab>(validTabs.includes(initialTab as Tab) ? (initialTab as Tab) : "overview");
  const [addOpen, setAddOpen] = useState(false);
  const [payments, setPayments] = useState(recentPayments);
  const [newPayment, setNewPayment] = useState({
    direction: "inbound", amount: "", method: "bank_transfer",
    reference: "", notes: "", paid_at: format(new Date(), "yyyy-MM-dd"), link: "",
  });
  const [linkable, setLinkable] = useState<LinkableOrder[] | null>(null);
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [editPayId, setEditPayId] = useState<string | null>(null);
  const [editPay, setEditPay] = useState({ direction: "", amount: "", method: "", reference: "", notes: "", paid_at: "", link: "", currency: "" });
  // Payments created by claims and recurring expenses keep their own source.
  const [editLinkable, setEditLinkable] = useState(true);
  const [savingPay, setSavingPay] = useState(false);

  // Balances change with every payment, so the list is read again each time.
  const loadLinkable = useCallback(() => {
    fetchLinkableOrders().then(setLinkable).catch(() => {
      setLinkable([]);
      toast.error("Orders could not be loaded, so this payment cannot be linked");
    });
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newPayment.amount) { toast.error("Amount required"); return; }
    const { link, ...fields } = newPayment;
    setSaving(true);
    const res = await fetch("/api/accounting/payments", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...fields, ...linkFields(link), amount: Number(newPayment.amount) }),
    });
    setSaving(false);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error ?? "Failed");
      return;
    }
    const created = await res.json();
    setPayments((prev) => [created, ...prev]);
    setNewPayment({ direction: "inbound", amount: "", method: "bank_transfer", reference: "", notes: "", paid_at: format(new Date(), "yyyy-MM-dd"), link: "" });
    router.refresh();
    setAddOpen(false);
    toast.success("Payment recorded");
  }

  function startEditPayment(p: PaymentRecord) {
    const isOrder = (p.source_type === "sales_order" || p.source_type === "purchase_order") && !!p.source_id;
    setEditPay({
      direction: p.direction, amount: String(p.amount), method: p.method ?? "other", reference: p.reference ?? "", notes: p.notes ?? "",
      paid_at: p.paid_at?.split("T")[0] ?? "", link: isOrder ? `${p.source_type}:${p.source_id}` : "", currency: p.currency,
    });
    setEditLinkable(p.source_type === "manual" || isOrder);
    loadLinkable();
    setEditPayId(p.id);
  }

  async function saveEditPayment() {
    if (!editPayId) return;
    setSavingPay(true);
    const { link, ...fields } = editPay;
    const res = await fetch(`/api/accounting/payments/${editPayId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...fields, ...(editLinkable ? linkFields(link) : {}), amount: Number(editPay.amount) }),
    });
    if (res.ok) {
      const updated = await res.json();
      setPayments((prev) => prev.map((p) => p.id === editPayId ? updated : p));
      setEditPayId(null);
      toast.success("Payment updated");
      router.refresh();
    } else {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error ?? "Failed to save");
    }
    setSavingPay(false);
  }

  async function deletePayment(id: string) {
    if (!confirm("Delete this payment record?")) return;
    const res = await fetch(`/api/accounting/payments/${id}`, { method: "DELETE" });
    if (res.ok) { setPayments((prev) => prev.filter((p) => p.id !== id)); toast.success("Deleted"); router.refresh(); }
    else toast.error("Failed to delete");
  }

  const TABS: { key: Tab; label: string; icon: React.ElementType }[] = [
    { key: "overview", label: "Overview", icon: BarChart3 },
    { key: "pl", label: "P&L Statement", icon: TrendingUp },
    { key: "balance-sheet", label: "Balance Sheet", icon: Landmark },
    { key: "ar-aging", label: "AR Aging", icon: ArrowDownLeft },
    { key: "ap-aging", label: "AP Aging", icon: ArrowUpRight },
    { key: "accounts", label: "Chart of Accounts", icon: BookOpen },
    { key: "journals", label: "Journal Entries", icon: DollarSign },
    { key: "recurring-expenses", label: "Recurring Expenses", icon: Repeat },
    { key: "fixed-assets", label: "Fixed Assets", icon: Building2 },
    { key: "loans", label: "Loans & Financing", icon: CreditCard },
    { key: "bank-recon", label: "Bank Reconciliation", icon: FileText },
  ];

  return (
    <div className="space-y-5">
      {/* Export CSV */}
      <div className="flex justify-end">
        <CsvToolbar
          exportFilename="accounting.csv"
          onExport={async () => {
            const res = await fetch("/api/accounting/journals");
            const data = await res.json();
            const rows = Array.isArray(data) ? data : [];
            return rows.map((j: Record<string, unknown>) => ({
              date: j.transaction_date, description: j.description,
              debit: j.debit_amount, credit: j.credit_amount,
              account: (j as { accounts?: { name?: string } }).accounts?.name ?? "",
            }));
          }}
        />
      </div>

      {/* Tab bar */}
      <div className="flex items-center gap-1 flex-wrap border-b border-slate-200 pb-0">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              "flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px",
              tab === t.key
                ? "border-indigo-600 text-indigo-700"
                : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
            )}
          >
            <t.icon className="h-3.5 w-3.5" />
            {t.label}
          </button>
        ))}
      </div>

      {/* Overview tab */}
      {tab === "overview" && (
        <div className="space-y-6">
          {/* KPI cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {[
              { label: "Total Received", value: summary.total_inbound, icon: ArrowDownLeft, color: "text-green-600", bg: "bg-green-50" },
              { label: "Total Paid Out", value: summary.total_outbound, icon: ArrowUpRight, color: "text-red-500", bg: "bg-red-50" },
              { label: "Net Cash Flow", value: summary.net_cash, icon: DollarSign, color: summary.net_cash >= 0 ? "text-green-600" : "text-red-500", bg: summary.net_cash >= 0 ? "bg-green-50" : "bg-red-50" },
              { label: "Accounts Receivable", value: summary.accounts_receivable, icon: TrendingUp, color: "text-blue-600", bg: "bg-blue-50" },
              { label: "Accounts Payable", value: summary.accounts_payable, icon: TrendingDown, color: "text-orange-600", bg: "bg-orange-50" },
            ].map((kpi) => (
              <Card key={kpi.label} className="border-slate-200/80 rounded-2xl">
                <CardContent className="p-4">
                  <div className={`inline-flex p-2 rounded-lg ${kpi.bg} mb-3`}>
                    <kpi.icon className={`h-5 w-5 ${kpi.color}`} />
                  </div>
                  <div className={`text-2xl font-bold ${kpi.color}`}>{fmt(kpi.value)}</div>
                  <div className="text-xs text-slate-500 mt-1">{kpi.label}</div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Payment records */}
          <Card className="border-slate-200/80 rounded-2xl">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  <DollarSign className="h-4 w-4 text-indigo-600" />
                  Payment Records
                </CardTitle>
                <Button size="sm" className="rounded-xl bg-indigo-600 hover:bg-indigo-700" onClick={() => { if (!addOpen) loadLinkable(); setAddOpen(!addOpen); }}>
                  <Plus className="h-4 w-4 mr-1" />Record Payment
                </Button>
              </div>
            </CardHeader>
            <CardContent className="pt-0 space-y-3">
              {addOpen && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
                  <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                    <select className="h-10 rounded-xl border border-input bg-background px-3 text-sm"
                      value={newPayment.direction} onChange={(e) => setNewPayment((p) => ({ ...p, direction: e.target.value }))}>
                      <option value="inbound">Inbound (Received)</option>
                      <option value="outbound">Outbound (Paid)</option>
                    </select>
                    <Input placeholder="Amount *" type="number" min="0" step="0.01" value={newPayment.amount}
                      onChange={(e) => setNewPayment((p) => ({ ...p, amount: e.target.value }))} className="rounded-xl" />
                    <select className="h-10 rounded-xl border border-input bg-background px-3 text-sm"
                      value={newPayment.method} onChange={(e) => setNewPayment((p) => ({ ...p, method: e.target.value }))}>
                      {Object.entries(METHOD_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                    <Input placeholder="Reference" value={newPayment.reference}
                      onChange={(e) => setNewPayment((p) => ({ ...p, reference: e.target.value }))} className="rounded-xl" />
                    <Input type="date" value={newPayment.paid_at}
                      onChange={(e) => setNewPayment((p) => ({ ...p, paid_at: e.target.value }))} className="rounded-xl" />
                    <Input placeholder="Notes" value={newPayment.notes}
                      onChange={(e) => setNewPayment((p) => ({ ...p, notes: e.target.value }))} className="rounded-xl" />
                    <div className="sm:col-span-2">
                      <LinkedOrderSelect
                        className="h-10 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-sm"
                        value={newPayment.link} orders={linkable} direction={newPayment.direction}
                        onChange={(link, order) => setNewPayment((p) => ({
                          ...p, link,
                          amount: p.amount || (order && order.outstanding > 0 ? String(order.outstanding) : ""),
                          reference: p.reference || (order?.number ?? ""),
                        }))}
                      />
                      <p className="mt-1 text-xs text-slate-500">
                        Link payments for an order so its balance goes down. An unlinked outbound payment counts as an expense.
                      </p>
                    </div>
                    <div className="sm:col-span-2 md:col-span-4 flex gap-2 justify-end">
                      <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => setAddOpen(false)}>Cancel</Button>
                      <Button type="submit" size="sm" className="rounded-xl bg-indigo-600 hover:bg-indigo-700" disabled={saving}>
                        {saving ? "Saving…" : "Record"}
                      </Button>
                    </div>
                  </form>
                </div>
              )}

              {payments.length === 0 ? (
                <div className="flex items-center gap-2 py-8 justify-center text-slate-400">
                  <AlertCircle className="h-4 w-4" />
                  <span className="text-sm">No payment records yet</span>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm" data-no-scroll>
                    <thead className="text-slate-500 text-xs uppercase tracking-wide border-b border-slate-100">
                      <tr>
                        <th className="pb-2 text-left">Date</th>
                        <th className="pb-2 text-left">Direction</th>
                        <th className="pb-2 text-left">Method</th>
                        <th className="pb-2 text-left">Reference</th>
                        <th className="pb-2 text-right">Amount</th>
                        <th className="pb-2 text-right w-20">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {payments.map((p) => {
                        const isEditing = editPayId === p.id;
                        if (isEditing) {
                          return (
                            <tr key={p.id} className="bg-indigo-50/30">
                              <td className="py-2 pr-2"><Input type="date" value={editPay.paid_at} onChange={(e) => setEditPay((prev) => ({ ...prev, paid_at: e.target.value }))} className="h-8 text-xs" /></td>
                              <td className="py-2 pr-2">
                                <select value={editPay.direction} onChange={(e) => setEditPay((prev) => ({ ...prev, direction: e.target.value }))} className="h-8 text-xs border border-slate-200 rounded-lg px-2 bg-white">
                                  <option value="inbound">Inbound</option><option value="outbound">Outbound</option>
                                </select>
                              </td>
                              <td className="py-2 pr-2">
                                <select value={editPay.method} onChange={(e) => setEditPay((prev) => ({ ...prev, method: e.target.value }))} className="h-8 text-xs border border-slate-200 rounded-lg px-2 bg-white">
                                  {Object.entries(METHOD_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                                </select>
                              </td>
                              <td className="py-2 pr-2 space-y-1">
                                <Input value={editPay.reference} onChange={(e) => setEditPay((prev) => ({ ...prev, reference: e.target.value }))} className="h-8 text-xs" />
                                {editLinkable && (
                                  <LinkedOrderSelect
                                    className="h-8 w-full max-w-64 text-xs border border-slate-200 rounded-lg px-2 bg-white"
                                    value={editPay.link} orders={linkable} direction={editPay.direction}
                                    onChange={(link, order) => setEditPay((prev) => ({ ...prev, link, currency: order?.currency ?? prev.currency }))}
                                  />
                                )}
                              </td>
                              <td className="py-2 pr-2"><Input type="number" min="0" step="0.01" value={editPay.amount} onChange={(e) => setEditPay((prev) => ({ ...prev, amount: e.target.value }))} className="h-8 text-xs text-right" /></td>
                              <td className="py-2 text-right">
                                <div className="flex gap-1 justify-end">
                                  <button onClick={saveEditPayment} disabled={savingPay} className="p-1 rounded text-green-600 hover:bg-green-50"><Save className="h-3.5 w-3.5" /></button>
                                  <button onClick={() => setEditPayId(null)} className="p-1 rounded text-slate-400 hover:bg-slate-100"><X className="h-3.5 w-3.5" /></button>
                                </div>
                              </td>
                            </tr>
                          );
                        }
                        return (
                          <tr key={p.id} className="hover:bg-slate-50 group">
                            <td className="py-2 text-slate-500 text-xs">{p.paid_at ? format(new Date(p.paid_at), "dd MMM yyyy") : "—"}</td>
                            <td className="py-2">
                              <Badge className={`text-xs ${p.direction === "inbound" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                                {p.direction}
                              </Badge>
                            </td>
                            <td className="py-2 text-slate-500 text-xs">{p.method ? METHOD_LABELS[p.method] ?? p.method : "—"}</td>
                            <td className="py-2 text-slate-500 text-xs">
                              {p.reference || "—"}
                              {SOURCE_LABELS[p.source_type] && (
                                <Badge className="ml-2 text-xs bg-slate-100 text-slate-600">{SOURCE_LABELS[p.source_type]}</Badge>
                              )}
                            </td>
                            <td className={`py-2 text-right font-semibold ${p.direction === "inbound" ? "text-green-600" : "text-red-500"}`}>
                              {p.direction === "outbound" ? "-" : "+"}{p.currency} {fmt(p.amount)}
                            </td>
                            <td className="py-2 text-right">
                              <div className="flex gap-1 justify-end opacity-0 group-hover:opacity-100 transition-opacity">
                                <button onClick={() => startEditPayment(p)} className="p-1 rounded text-slate-400 hover:text-indigo-600 hover:bg-indigo-50"><Pencil className="h-3.5 w-3.5" /></button>
                                <button onClick={() => deletePayment(p.id)} className="p-1 rounded text-slate-400 hover:text-red-500 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "pl" && <PLStatement />}
      {tab === "balance-sheet" && <BalanceSheet />}
      {tab === "ar-aging" && <AgingTable type="ar" />}
      {tab === "ap-aging" && <AgingTable type="ap" />}
      {tab === "accounts" && <ChartOfAccounts />}
      {tab === "journals" && <JournalEntries />}
      {tab === "recurring-expenses" && <RecurringExpensesView />}
      {tab === "fixed-assets" && <FixedAssetsView />}
      {tab === "loans" && <LoansView />}
      {tab === "bank-recon" && <BankReconciliationView />}
    </div>
  );
}

// Re-export for backward compat
export { AccountingEnterpriseView as AccountingDashboardView };
