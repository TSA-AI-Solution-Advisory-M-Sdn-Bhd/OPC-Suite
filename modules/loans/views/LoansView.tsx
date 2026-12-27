"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
import {
  Landmark,
  CreditCard,
  DollarSign,
  Plus,
  Calendar,
  TrendingDown,
  ChevronDown,
  ChevronUp,
  Trash2,
  Percent,
  Banknote,
  X,
} from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

const LOAN_TYPES = [
  { value: "bank_loan", label: "Bank Loan" },
  { value: "vehicle_loan", label: "Vehicle Loan" },
  { value: "mortgage", label: "Mortgage" },
  { value: "credit_line", label: "Credit Line" },
  { value: "shareholder_loan", label: "Shareholder Loan" },
  { value: "equipment_finance", label: "Equipment Finance" },
  { value: "other", label: "Other" },
] as const;

const LOAN_STATUSES = [
  { value: "active", label: "Active" },
  { value: "paid_off", label: "Paid Off" },
  { value: "defaulted", label: "Defaulted" },
] as const;

const CURRENCIES = ["MYR", "USD", "SGD", "EUR", "GBP"] as const;

type LoanType = (typeof LOAN_TYPES)[number]["value"];
type LoanStatus = (typeof LOAN_STATUSES)[number]["value"];

interface LoanPayment {
  id: string;
  loan_id: string;
  payment_date: string;
  amount: number;
  principal_portion: number;
  interest_portion: number;
  remaining_balance: number;
  notes: string | null;
  created_at: string;
}

interface Loan {
  id: string;
  loan_number: string;
  name: string;
  lender: string;
  loan_type: LoanType;
  principal_amount: number;
  interest_rate: number;
  currency: string;
  term_months: number;
  monthly_payment: number;
  start_date: string;
  maturity_date: string;
  outstanding_balance: number;
  total_interest_paid: number;
  payment_day: number;
  status: LoanStatus;
  notes: string | null;
  created_at: string;
  payments?: LoanPayment[];
}

const TYPE_BADGE: Record<string, string> = {
  bank_loan: "bg-blue-100 text-blue-700",
  vehicle_loan: "bg-cyan-100 text-cyan-700",
  mortgage: "bg-violet-100 text-violet-700",
  credit_line: "bg-amber-100 text-amber-700",
  shareholder_loan: "bg-pink-100 text-pink-700",
  equipment_finance: "bg-teal-100 text-teal-700",
  other: "bg-slate-100 text-slate-600",
};

const STATUS_BADGE: Record<string, string> = {
  active: "bg-green-100 text-green-700",
  paid_off: "bg-indigo-100 text-indigo-700",
  defaulted: "bg-red-100 text-red-700",
};

function fmtNum(n: number) {
  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function typeLabel(t: string) {
  return LOAN_TYPES.find((lt) => lt.value === t)?.label ?? t;
}

/* ------------------------------------------------------------------ */
/*  Empty form state                                                   */
/* ------------------------------------------------------------------ */

const EMPTY_FORM = {
  name: "",
  lender: "",
  loan_type: "bank_loan" as LoanType,
  principal_amount: "",
  interest_rate: "",
  term_months: "12",
  monthly_payment: "",
  start_date: format(new Date(), "yyyy-MM-dd"),
  payment_day: "1",
  currency: "MYR",
  notes: "",
};

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export function LoansView() {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detailCache, setDetailCache] = useState<Record<string, Loan>>({});
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payForm, setPayForm] = useState({ amount: "", payment_date: format(new Date(), "yyyy-MM-dd"), notes: "" });
  const [payingLoading, setPayingLoading] = useState(false);

  /* ---------- Fetch loans ---------- */

  const fetchLoans = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/loans");
      if (!res.ok) throw new Error();
      const data: Loan[] = await res.json();
      setLoans(data);
    } catch {
      toast.error("Failed to load loans");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchLoans(); }, [fetchLoans]);

  /* ---------- Fetch loan detail (with payments) ---------- */

  const fetchDetail = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/loans/${id}`);
      if (!res.ok) throw new Error();
      const data: Loan = await res.json();
      setDetailCache((prev) => ({ ...prev, [id]: data }));
    } catch {
      toast.error("Failed to load loan details");
    }
  }, []);

  const toggleExpand = (id: string) => {
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(id);
    if (!detailCache[id]) fetchDetail(id);
  };

  /* ---------- Create loan ---------- */

  const handleCreate = async () => {
    if (!form.name || !form.lender || !form.principal_amount || !form.start_date) {
      toast.error("Please fill in all required fields");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/loans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          lender: form.lender,
          loan_type: form.loan_type,
          principal_amount: Number(form.principal_amount),
          interest_rate: form.interest_rate ? Number(form.interest_rate) : 0,
          term_months: Number(form.term_months) || 12,
          monthly_payment: form.monthly_payment ? Number(form.monthly_payment) : 0,
          start_date: form.start_date,
          payment_day: Number(form.payment_day) || 1,
          currency: form.currency,
          notes: form.notes || null,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to create loan");
      }
      toast.success("Loan created");
      setForm(EMPTY_FORM);
      setShowForm(false);
      fetchLoans();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to create loan");
    } finally {
      setSaving(false);
    }
  };

  /* ---------- Delete loan ---------- */

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this loan? This cannot be undone.")) return;
    try {
      const res = await fetch(`/api/loans/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      toast.success("Loan deleted");
      setLoans((prev) => prev.filter((l) => l.id !== id));
      if (expandedId === id) setExpandedId(null);
    } catch {
      toast.error("Failed to delete loan");
    }
  };

  /* ---------- Record payment ---------- */

  const openPay = (loan: Loan) => {
    setPayingId(loan.id);
    setPayForm({
      amount: String(loan.monthly_payment),
      payment_date: format(new Date(), "yyyy-MM-dd"),
      notes: "",
    });
  };

  const handlePay = async () => {
    if (!payingId || !payForm.amount) return;
    setPayingLoading(true);
    try {
      const res = await fetch(`/api/loans/${payingId}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(payForm.amount),
          payment_date: payForm.payment_date,
          notes: payForm.notes || null,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Payment failed");
      }
      const payment: LoanPayment = await res.json();
      toast.success(
        `Payment recorded — Principal: ${fmtNum(payment.principal_portion)}, Interest: ${fmtNum(payment.interest_portion)}`
      );
      setPayingId(null);
      fetchLoans();
      if (detailCache[payment.loan_id]) fetchDetail(payment.loan_id);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Payment failed");
    } finally {
      setPayingLoading(false);
    }
  };

  /* ---------- Filters ---------- */

  const filtered = loans.filter((l) => {
    if (filterType !== "all" && l.loan_type !== filterType) return false;
    if (filterStatus !== "all" && l.status !== filterStatus) return false;
    return true;
  });

  /* ---------- Summary ---------- */

  const activeLoans = loans.filter((l) => l.status === "active");
  const totalOutstanding = activeLoans.reduce((s, l) => s + Number(l.outstanding_balance), 0);
  const totalMonthly = activeLoans.reduce((s, l) => s + Number(l.monthly_payment), 0);
  const totalInterest = loans.reduce((s, l) => s + Number(l.total_interest_paid ?? 0), 0);

  /* ---------- Auto-calc monthly payment ---------- */

  const calcPreview = () => {
    const p = Number(form.principal_amount);
    const r = Number(form.interest_rate);
    const t = Number(form.term_months) || 12;
    if (!p || p <= 0) return null;
    if (r > 0) {
      const mr = r / 100 / 12;
      return Math.round((p * mr * Math.pow(1 + mr, t)) / (Math.pow(1 + mr, t) - 1) * 100) / 100;
    }
    return Math.round((p / t) * 100) / 100;
  };

  const previewPayment = calcPreview();

  /* ---------------------------------------------------------------- */
  /*  Render                                                           */
  /* ---------------------------------------------------------------- */

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between rounded-2xl bg-white p-5 shadow-sm border">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 flex items-center gap-2">
            <Landmark className="h-6 w-6 text-indigo-600" />
            Loans & Financing
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {loans.length} loan{loans.length !== 1 ? "s" : ""} tracked
          </p>
        </div>
        <Button
          onClick={() => setShowForm(!showForm)}
          className="rounded-xl bg-indigo-600 shadow-md shadow-indigo-500/30 hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4 mr-2" />
          Add Loan
        </Button>
      </div>

      {/* Summary cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="rounded-2xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Total Outstanding</CardTitle>
            <DollarSign className="h-4 w-4 text-indigo-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-slate-900">{fmtNum(totalOutstanding)}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Monthly Payments</CardTitle>
            <Banknote className="h-4 w-4 text-indigo-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-slate-900">{fmtNum(totalMonthly)}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Total Interest Paid</CardTitle>
            <Percent className="h-4 w-4 text-indigo-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-slate-900">{fmtNum(totalInterest)}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Active Loans</CardTitle>
            <CreditCard className="h-4 w-4 text-indigo-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-slate-900">{activeLoans.length}</p>
          </CardContent>
        </Card>
      </div>

      {/* Add loan form */}
      {showForm && (
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Plus className="h-5 w-5 text-indigo-600" />
              New Loan
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Name *</Label>
                <Input
                  placeholder="e.g. Business Term Loan"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Lender *</Label>
                <Input
                  placeholder="e.g. Maybank, CIMB"
                  value={form.lender}
                  onChange={(e) => setForm((f) => ({ ...f, lender: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Loan Type</Label>
                <Select value={form.loan_type} onValueChange={(v) => setForm((f) => ({ ...f, loan_type: v as LoanType }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {LOAN_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Principal Amount *</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="100000"
                  value={form.principal_amount}
                  onChange={(e) => setForm((f) => ({ ...f, principal_amount: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Interest Rate % (annual)</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="5.5"
                  value={form.interest_rate}
                  onChange={(e) => setForm((f) => ({ ...f, interest_rate: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Term (months)</Label>
                <Input
                  type="number"
                  min={1}
                  placeholder="12"
                  value={form.term_months}
                  onChange={(e) => setForm((f) => ({ ...f, term_months: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>
                  Monthly Payment
                  {previewPayment && !form.monthly_payment && (
                    <span className="ml-2 text-xs text-indigo-600 font-normal">
                      auto: {fmtNum(previewPayment)}
                    </span>
                  )}
                </Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="Auto-calculated"
                  value={form.monthly_payment}
                  onChange={(e) => setForm((f) => ({ ...f, monthly_payment: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Start Date *</Label>
                <Input
                  type="date"
                  value={form.start_date}
                  onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Payment Day of Month (1-28)</Label>
                <Input
                  type="number"
                  min={1}
                  max={28}
                  value={form.payment_day}
                  onChange={(e) => setForm((f) => ({ ...f, payment_day: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Currency</Label>
                <Select value={form.currency} onValueChange={(v) => setForm((f) => ({ ...f, currency: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Notes</Label>
                <Input
                  placeholder="Optional notes..."
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                />
              </div>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <Button
                onClick={handleCreate}
                disabled={saving}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700"
              >
                {saving ? "Saving..." : "Create Loan"}
              </Button>
              <Button variant="ghost" onClick={() => { setShowForm(false); setForm(EMPTY_FORM); }}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <Select value={filterType} onValueChange={setFilterType}>
          <SelectTrigger className="w-[180px]"><SelectValue placeholder="Loan Type" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            {LOAN_TYPES.map((t) => (
              <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            {LOAN_STATUSES.map((s) => (
              <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {(filterType !== "all" || filterStatus !== "all") && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => { setFilterType("all"); setFilterStatus("all"); }}
            className="text-slate-500"
          >
            <X className="h-3.5 w-3.5 mr-1" /> Clear
          </Button>
        )}
      </div>

      {/* Loans list */}
      {loading ? (
        <div className="py-20 text-center text-slate-400">Loading loans...</div>
      ) : filtered.length === 0 ? (
        <Card className="rounded-2xl">
          <CardContent className="py-16 text-center text-slate-400">
            <Landmark className="mx-auto h-10 w-10 mb-3 opacity-40" />
            <p>No loans found. Add your first loan to get started.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((loan) => {
            const paidPct = loan.principal_amount > 0
              ? Math.min(100, Math.round(((loan.principal_amount - loan.outstanding_balance) / loan.principal_amount) * 100))
              : 0;
            const isExpanded = expandedId === loan.id;
            const detail = detailCache[loan.id];

            return (
              <Card key={loan.id} className="rounded-2xl overflow-hidden">
                <div
                  className="flex flex-col lg:flex-row lg:items-center gap-4 p-5 cursor-pointer hover:bg-slate-50/60 transition-colors"
                  onClick={() => toggleExpand(loan.id)}
                >
                  {/* Left info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono text-slate-400">{loan.loan_number}</span>
                      <Badge className={cn("text-[10px]", TYPE_BADGE[loan.loan_type] ?? TYPE_BADGE.other)}>
                        {typeLabel(loan.loan_type)}
                      </Badge>
                      <Badge className={cn("text-[10px]", STATUS_BADGE[loan.status] ?? "bg-slate-100 text-slate-600")}>
                        {loan.status.replace("_", " ")}
                      </Badge>
                    </div>
                    <p className="mt-1 font-semibold text-slate-900 truncate">{loan.name}</p>
                    <p className="text-sm text-slate-500">{loan.lender}</p>
                  </div>

                  {/* Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm lg:flex-shrink-0">
                    <div>
                      <p className="text-slate-400 text-xs">Principal</p>
                      <p className="font-medium text-slate-700">{loan.currency} {fmtNum(loan.principal_amount)}</p>
                    </div>
                    <div>
                      <p className="text-slate-400 text-xs">Outstanding</p>
                      <p className="font-medium text-slate-900">{loan.currency} {fmtNum(loan.outstanding_balance)}</p>
                    </div>
                    <div>
                      <p className="text-slate-400 text-xs">Rate</p>
                      <p className="font-medium text-slate-700">{loan.interest_rate}%</p>
                    </div>
                    <div>
                      <p className="text-slate-400 text-xs">Monthly</p>
                      <p className="font-medium text-slate-700">{loan.currency} {fmtNum(loan.monthly_payment)}</p>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full lg:w-32 flex-shrink-0">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-slate-400">Paid</span>
                      <span className="font-medium text-indigo-600">{paidPct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-indigo-600 transition-all"
                        style={{ width: `${paidPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                    {loan.status === "active" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="rounded-lg text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                        onClick={() => openPay(loan)}
                      >
                        <Banknote className="h-3.5 w-3.5 mr-1" />
                        Pay
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-red-500 hover:text-red-700 hover:bg-red-50"
                      onClick={() => handleDelete(loan.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    )}
                  </div>
                </div>

                {/* Inline payment form */}
                {payingId === loan.id && (
                  <div className="border-t px-5 py-4 bg-indigo-50/40" onClick={(e) => e.stopPropagation()}>
                    <p className="text-sm font-medium text-slate-700 mb-3 flex items-center gap-1.5">
                      <Banknote className="h-4 w-4 text-indigo-600" />
                      Record Payment
                    </p>
                    <div className="flex flex-wrap items-end gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Amount</Label>
                        <Input
                          type="number"
                          min={0}
                          step="0.01"
                          className="w-40"
                          value={payForm.amount}
                          onChange={(e) => setPayForm((f) => ({ ...f, amount: e.target.value }))}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Date</Label>
                        <Input
                          type="date"
                          className="w-40"
                          value={payForm.payment_date}
                          onChange={(e) => setPayForm((f) => ({ ...f, payment_date: e.target.value }))}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Notes</Label>
                        <Input
                          placeholder="Optional"
                          className="w-48"
                          value={payForm.notes}
                          onChange={(e) => setPayForm((f) => ({ ...f, notes: e.target.value }))}
                        />
                      </div>
                      <Button
                        size="sm"
                        onClick={handlePay}
                        disabled={payingLoading}
                        className="rounded-lg bg-indigo-600 hover:bg-indigo-700"
                      >
                        {payingLoading ? "Processing..." : "Submit Payment"}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setPayingId(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}

                {/* Expanded detail */}
                {isExpanded && (
                  <div className="border-t px-5 py-4 bg-slate-50/50">
                    <div className="grid gap-4 sm:grid-cols-3 text-sm mb-4">
                      <div className="flex items-center gap-2 text-slate-500">
                        <Calendar className="h-3.5 w-3.5" />
                        Start: {format(new Date(loan.start_date), "dd MMM yyyy")}
                      </div>
                      <div className="flex items-center gap-2 text-slate-500">
                        <Calendar className="h-3.5 w-3.5" />
                        Maturity: {format(new Date(loan.maturity_date), "dd MMM yyyy")}
                      </div>
                      <div className="flex items-center gap-2 text-slate-500">
                        <TrendingDown className="h-3.5 w-3.5" />
                        Total Interest Paid: {loan.currency} {fmtNum(loan.total_interest_paid ?? 0)}
                      </div>
                    </div>
                    {loan.notes && (
                      <p className="text-sm text-slate-500 mb-4 italic">{loan.notes}</p>
                    )}

                    {/* Payment history */}
                    {detail?.payments && detail.payments.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="text-left text-xs text-slate-400 border-b">
                              <th className="pb-2 pr-4">Date</th>
                              <th className="pb-2 pr-4 text-right">Amount</th>
                              <th className="pb-2 pr-4 text-right">Principal</th>
                              <th className="pb-2 pr-4 text-right">Interest</th>
                              <th className="pb-2 pr-4 text-right">Remaining</th>
                              <th className="pb-2">Notes</th>
                            </tr>
                          </thead>
                          <tbody>
                            {detail.payments.map((p) => (
                              <tr key={p.id} className="border-b border-slate-100 last:border-0">
                                <td className="py-2 pr-4 text-slate-600">
                                  {format(new Date(p.payment_date), "dd MMM yyyy")}
                                </td>
                                <td className="py-2 pr-4 text-right font-medium text-slate-900">
                                  {fmtNum(p.amount)}
                                </td>
                                <td className="py-2 pr-4 text-right text-green-600">
                                  {fmtNum(p.principal_portion)}
                                </td>
                                <td className="py-2 pr-4 text-right text-amber-600">
                                  {fmtNum(p.interest_portion)}
                                </td>
                                <td className="py-2 pr-4 text-right text-slate-700">
                                  {fmtNum(p.remaining_balance)}
                                </td>
                                <td className="py-2 text-slate-400 truncate max-w-[200px]">
                                  {p.notes ?? "—"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : detail ? (
                      <p className="text-sm text-slate-400">No payments recorded yet.</p>
                    ) : (
                      <p className="text-sm text-slate-400">Loading payment history...</p>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
