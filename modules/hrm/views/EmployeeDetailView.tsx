"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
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
import { useCurrency } from "@/hooks/useCurrency";
import { toast } from "sonner";
import {
  ArrowLeft,
  User,
  Building2,
  Calendar,
  Wallet,
  Receipt,
  Clock,
  FileText,
  Mail,
  Phone,
  Briefcase,
  Pencil,
  Save,
  X,
  Loader2,
  Crown,
  Plus,
  Trash2,
  Sparkles,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface Employee {
  id: string;
  employee_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  department: string | null;
  department_id: string | null;
  position: string | null;
  employment_type: string;
  join_date: string | null;
  status: string;
  basic_salary: number;
  bank_name?: string | null;
  bank_account?: string | null;
  departments?: { id: string; name: string } | null;
}

interface PayrollItem {
  id: string;
  employee_id: string;
  basic_salary: number;
  gross_pay: number;
  total_deductions: number;
  net_pay: number;
  payroll_runs?: { id: string; period_start: string; period_end: string; status: string } | null;
}

interface PayrollRun {
  id: string;
  period_start: string;
  period_end: string;
  status: string;
  items: PayrollItem[];
}

interface Claim {
  id: string;
  claim_number: string;
  title: string;
  amount_claimed: number;
  amount_approved?: number;
  currency: string;
  status: string;
  created_at: string;
  expense_category?: string;
}

interface LeaveRequest {
  id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  days: number;
  status: string;
  reason: string | null;
}

interface AttendanceRecord {
  id: string;
  date: string;
  clock_in: string | null;
  clock_out: string | null;
  status: string;
  notes: string | null;
}

type Tab = "overview" | "payroll" | "claims" | "leave" | "attendance";

const STATUS_COLORS: Record<string, string> = {
  active: "bg-green-100 text-green-700",
  inactive: "bg-slate-100 text-slate-600",
  terminated: "bg-red-100 text-red-700",
  pending: "bg-amber-100 text-amber-700",
  approved: "bg-green-100 text-green-700",
  rejected: "bg-red-100 text-red-700",
  present: "bg-green-100 text-green-700",
  absent: "bg-red-100 text-red-700",
  late: "bg-amber-100 text-amber-700",
  half_day: "bg-blue-100 text-blue-700",
  leave: "bg-purple-100 text-purple-700",
  draft: "bg-slate-100 text-slate-600",
  submitted: "bg-blue-100 text-blue-700",
  paid: "bg-green-100 text-green-700",
  completed: "bg-green-100 text-green-700",
};

const ALL_TABS: { key: Tab; label: string; icon: React.ElementType }[] = [
  { key: "overview", label: "Overview", icon: User },
  { key: "payroll", label: "Payroll", icon: Wallet },
  { key: "claims", label: "Expense Claims", icon: Receipt },
  { key: "leave", label: "Time Off", icon: Calendar },
  { key: "attendance", label: "Attendance", icon: Clock },
];

export function EmployeeDetailView({ employee }: { employee: Employee }) {
  const router = useRouter();
  const currency = useCurrency();
  const supabase = createClient();
  const [tab, setTab] = useState<Tab>("overview");
  const [payrollItems, setPayrollItems] = useState<PayrollItem[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [trackAttendance, setTrackAttendance] = useState(false);

  const isSelf = employee.employment_type === "self";

  // Mirror the HRM dashboard: hide Attendance tab unless the user has
  // explicitly enabled tracking via automation_settings.track_attendance.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || cancelled) return;
      const { data } = await supabase
        .from("user_profiles")
        .select("automation_settings")
        .eq("id", user.id)
        .maybeSingle();
      if (cancelled) return;
      const s = (data?.automation_settings as Record<string, unknown> | null) ?? {};
      setTrackAttendance(s.track_attendance === true);
    })();
    return () => { cancelled = true; };
  }, [supabase]);

  const TABS = useMemo(
    () => ALL_TABS.filter((t) => t.key !== "attendance" || trackAttendance),
    [trackAttendance],
  );

  useEffect(() => {
    if (!TABS.some((t) => t.key === tab)) setTab("overview");
  }, [TABS, tab]);
  const [editForm, setEditForm] = useState({
    name: employee.name,
    email: employee.email ?? "",
    phone: employee.phone ?? "",
    position: employee.position ?? "",
    employment_type: employee.employment_type,
    status: employee.status,
    basic_salary: String(employee.basic_salary),
    bank_name: employee.bank_name ?? "",
    bank_account: employee.bank_account ?? "",
  });

  async function handleSaveEmployee() {
    if (!editForm.name.trim()) {
      toast.error("Name is required");
      return;
    }
    setSaving(true);
    const res = await fetch(`/api/hrm/employees/${employee.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: editForm.name,
        email: editForm.email || null,
        phone: editForm.phone || null,
        position: editForm.position || null,
        employment_type: editForm.employment_type,
        status: editForm.status,
        basic_salary: parseFloat(editForm.basic_salary) || 0,
        bank_name: editForm.bank_name || null,
        bank_account: editForm.bank_account || null,
      }),
    });
    if (res.ok) {
      toast.success("Employee updated");
      setEditing(false);
      router.refresh();
    } else {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error || "Failed to save");
    }
    setSaving(false);
  }

  const fmt = useCallback(
    (amount: number, cur?: string) =>
      Number(amount).toLocaleString(undefined, {
        style: "currency",
        currency: cur || currency,
        minimumFractionDigits: 2,
      }),
    [currency],
  );

  const fetchPayroll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/payroll/runs");
      if (!res.ok) return;
      const runs: PayrollRun[] = await res.json();
      const items: PayrollItem[] = [];
      for (const run of runs) {
        if (!run.items) continue;
        for (const item of run.items) {
          if (item.employee_id === employee.id) {
            items.push({ ...item, payroll_runs: { id: run.id, period_start: run.period_start, period_end: run.period_end, status: run.status } });
          }
        }
      }
      setPayrollItems(items);
    } finally {
      setLoading(false);
    }
  }, [employee.id]);

  const fetchClaims = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/claims?employee_id=${employee.id}&claim_type=employee`);
      if (res.ok) {
        const result = await res.json();
        setClaims(Array.isArray(result) ? result : (result.data ?? []));
      }
    } finally {
      setLoading(false);
    }
  }, [employee.id]);

  const fetchLeave = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/hrm/leave?employee_id=${employee.id}`);
      if (res.ok) setLeaves(await res.json());
    } finally {
      setLoading(false);
    }
  }, [employee.id]);

  const fetchAttendance = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/hrm/attendance?employee_id=${employee.id}`);
      if (res.ok) setAttendance(await res.json());
    } finally {
      setLoading(false);
    }
  }, [employee.id]);

  useEffect(() => {
    if (tab === "payroll") fetchPayroll();
    if (tab === "claims") fetchClaims();
    if (tab === "leave") fetchLeave();
    if (tab === "attendance") fetchAttendance();
  }, [tab, fetchPayroll, fetchClaims, fetchLeave, fetchAttendance]);

  const deptName = employee.departments?.name ?? employee.department ?? "—";

  return (
    <div className="space-y-5">
      {/* Back button */}
      <Link href="/dashboard/hrm">
        <Button variant="ghost" size="sm" className="gap-1.5 text-slate-500 hover:text-slate-700">
          <ArrowLeft className="h-4 w-4" />
          Back to HRM
        </Button>
      </Link>

      {/* Header card */}
      <Card className="rounded-2xl border-slate-200">
        <CardContent className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-start gap-5">
            <div className="w-14 h-14 rounded-2xl bg-indigo-100 flex items-center justify-center shrink-0">
              <User className="h-7 w-7 text-indigo-600" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-wrap">
                  <h1 className="text-2xl font-semibold text-slate-900">{employee.name}</h1>
                  <Badge className={STATUS_COLORS[employee.status] ?? "bg-slate-100 text-slate-600"}>
                    {employee.status}
                  </Badge>
                  {isSelf && (
                    <Badge className="bg-amber-100 text-amber-700">
                      <Crown className="h-3 w-3 inline mr-1" />Owner
                    </Badge>
                  )}
                </div>
                {!editing ? (
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setEditing(true)}>
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </Button>
                ) : (
                  <div className="flex gap-2">
                    <Button size="sm" className="gap-1.5" onClick={handleSaveEmployee} disabled={saving}>
                      {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setEditing(false)} disabled={saving}>
                      <X className="h-3.5 w-3.5 mr-1" /> Cancel
                    </Button>
                  </div>
                )}
              </div>
              <p className="text-sm text-slate-500 mt-1">
                {employee.employee_id}
                {employee.position ? ` · ${employee.position}` : ""}
              </p>

              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
                <InfoChip icon={Building2} label="Department" value={deptName} />
                <InfoChip
                  icon={Calendar}
                  label="Joined"
                  value={employee.join_date ? format(new Date(employee.join_date), "dd MMM yyyy") : "—"}
                />
                <InfoChip
                  icon={Briefcase}
                  label="Type"
                  value={employee.employment_type.replace("_", " ")}
                />
                <InfoChip
                  icon={Wallet}
                  label="Basic Salary"
                  value={fmt(employee.basic_salary)}
                />
              </div>
            </div>
          </div>

          {editing && (
            <div className="mt-6 border-t border-slate-100 pt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">Full Name *</Label>
                  <Input value={editForm.name} onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))} />
                </div>
                <div>
                  <Label className="text-xs">Position</Label>
                  <Input value={editForm.position} onChange={(e) => setEditForm((p) => ({ ...p, position: e.target.value }))} />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">Email</Label>
                  <Input type="email" value={editForm.email} onChange={(e) => setEditForm((p) => ({ ...p, email: e.target.value }))} />
                </div>
                <div>
                  <Label className="text-xs">Phone</Label>
                  <Input value={editForm.phone} onChange={(e) => setEditForm((p) => ({ ...p, phone: e.target.value }))} />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <Label className="text-xs">Employment Type</Label>
                  <Select value={editForm.employment_type} onValueChange={(v) => setEditForm((p) => ({ ...p, employment_type: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="self">Self (Owner)</SelectItem>
                      <SelectItem value="full_time">Full Time</SelectItem>
                      <SelectItem value="part_time">Part Time</SelectItem>
                      <SelectItem value="contract">Contract</SelectItem>
                      <SelectItem value="intern">Intern</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">Status</Label>
                  <Select value={editForm.status} onValueChange={(v) => setEditForm((p) => ({ ...p, status: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                      <SelectItem value="terminated">Terminated</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">Basic Salary</Label>
                  <Input type="number" min="0" step="0.01" value={editForm.basic_salary} onChange={(e) => setEditForm((p) => ({ ...p, basic_salary: e.target.value }))} />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">Bank Name</Label>
                  <Input value={editForm.bank_name} onChange={(e) => setEditForm((p) => ({ ...p, bank_name: e.target.value }))} />
                </div>
                <div>
                  <Label className="text-xs">Bank Account</Label>
                  <Input value={editForm.bank_account} onChange={(e) => setEditForm((p) => ({ ...p, bank_account: e.target.value }))} />
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-100 rounded-xl p-1 overflow-x-auto">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
              tab === key
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {tab === "overview" && <OverviewTab employee={employee} deptName={deptName} fmt={fmt} />}
      {tab === "payroll" && (
        <PayrollTab items={payrollItems} loading={loading} fmt={fmt} employeeId={employee.id} />
      )}
      {tab === "claims" && <ClaimsTab claims={claims} loading={loading} fmt={fmt} />}
      {tab === "leave" && <LeaveTab leaves={leaves} loading={loading} />}
      {tab === "attendance" && <AttendanceTab records={attendance} loading={loading} />}
    </div>
  );
}

/* ─── Small helper ──────────────────────────────────────────────── */

function InfoChip({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center">
        <Icon className="h-4 w-4 text-slate-500" />
      </div>
      <div className="min-w-0">
        <div className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">{label}</div>
        <div className="text-sm font-medium text-slate-700 capitalize truncate">{value}</div>
      </div>
    </div>
  );
}

function EmptyState({ icon: Icon, message }: { icon: React.ElementType; message: string }) {
  return (
    <div className="text-center py-16 text-slate-400">
      <Icon className="h-10 w-10 mx-auto mb-3 opacity-40" />
      <p>{message}</p>
    </div>
  );
}

/* ─── Overview Tab ──────────────────────────────────────────────── */

function OverviewTab({
  employee,
  deptName,
  fmt,
}: {
  employee: Employee;
  deptName: string;
  fmt: (n: number, c?: string) => string;
}) {
  const fields: { icon: React.ElementType; label: string; value: string }[] = [
    { icon: User, label: "Full Name", value: employee.name },
    { icon: FileText, label: "Employee ID", value: employee.employee_id },
    { icon: Mail, label: "Email", value: employee.email ?? "—" },
    { icon: Phone, label: "Phone", value: employee.phone ?? "—" },
    { icon: Building2, label: "Department", value: deptName },
    { icon: Briefcase, label: "Position", value: employee.position ?? "—" },
    { icon: Briefcase, label: "Employment Type", value: employee.employment_type.replace("_", " ") },
    {
      icon: Calendar,
      label: "Join Date",
      value: employee.join_date ? format(new Date(employee.join_date), "dd MMM yyyy") : "—",
    },
    { icon: Wallet, label: "Basic Salary", value: fmt(employee.basic_salary) },
    { icon: Wallet, label: "Bank Name", value: employee.bank_name ?? "—" },
    { icon: Wallet, label: "Bank Account", value: employee.bank_account ?? "—" },
  ];

  return (
    <Card className="rounded-2xl border-slate-200">
      <CardHeader className="pb-2">
        <CardTitle className="text-base text-slate-800">Employee Information</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {fields.map((f) => (
            <div key={f.label} className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0">
                <f.icon className="h-4 w-4 text-slate-400" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-400 font-medium">{f.label}</div>
                <div className="text-sm text-slate-700 font-medium capitalize truncate">{f.value}</div>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

/* ─── Payroll Tab ───────────────────────────────────────────────── */

interface PayComponent {
  id: string;
  kind: "allowance" | "incentive";
  label: string;
  amount: number;
  recurring: boolean;
  effective_from: string | null;
  effective_to: string | null;
  is_active: boolean;
  consumed_by_item_id: string | null;
}

function PayrollTab({
  items,
  loading,
  fmt,
  employeeId,
}: {
  items: PayrollItem[];
  loading: boolean;
  fmt: (n: number, c?: string) => string;
  employeeId: string;
}) {
  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-5">
      <PayComponentsPanel employeeId={employeeId} fmt={fmt} />
      {items.length === 0 ? (
        <EmptyState icon={Wallet} message="No payroll records found" />
      ) : (
        <PayrollHistoryTable items={items} fmt={fmt} />
      )}
    </div>
  );
}

/**
 * Standing allowances and incentives for this employee. Every payroll run adds
 * the components in force for its period into the employee's gross, so this is
 * where recurring pay beyond basic salary is defined.
 */
function PayComponentsPanel({
  employeeId,
  fmt,
}: {
  employeeId: string;
  fmt: (n: number, c?: string) => string;
}) {
  const [components, setComponents] = useState<PayComponent[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [form, setForm] = useState({
    kind: "allowance" as "allowance" | "incentive",
    label: "",
    amount: "",
    recurring: true,
    effective_from: "",
    effective_to: "",
  });

  const load = useCallback(async () => {
    const res = await fetch(`/api/hrm/employees/${employeeId}/pay-components`);
    if (!res.ok) { setLoading(false); return; }
    setComponents(await res.json());
    setLoading(false);
  }, [employeeId]);

  useEffect(() => { load(); }, [load]);

  async function addComponent() {
    if (!form.label.trim()) { toast.error("Give the component a name"); return; }
    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount < 0) { toast.error("Enter a valid amount"); return; }

    setSaving(true);
    const res = await fetch(`/api/hrm/employees/${employeeId}/pay-components`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: form.kind,
        label: form.label.trim(),
        amount,
        recurring: form.recurring,
        effective_from: form.effective_from || null,
        effective_to: form.effective_to || null,
      }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      toast.error(body?.error ?? "Could not add the component");
      setSaving(false);
      return;
    }
    setForm({ kind: "allowance", label: "", amount: "", recurring: true, effective_from: "", effective_to: "" });
    setAdding(false);
    setSaving(false);
    toast.success("Added — it will apply from the next payroll run");
    load();
  }

  async function removeComponent(component: PayComponent) {
    setRemoving(component.id);
    const res = await fetch(
      `/api/hrm/employees/${employeeId}/pay-components/${component.id}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      toast.error(body?.error ?? "Could not delete the component");
      setRemoving(null);
      return;
    }
    setComponents((prev) => prev.filter((c) => c.id !== component.id));
    setRemoving(null);
    toast.success("Deleted");
  }

  const monthlyTotal = components
    .filter((c) => c.is_active && c.recurring && !c.consumed_by_item_id)
    .reduce((sum, c) => sum + Number(c.amount), 0);

  return (
    <Card className="rounded-2xl border-slate-200">
      <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle className="text-base text-slate-800">Allowances &amp; Incentives</CardTitle>
          <p className="text-xs text-slate-500 mt-1">
            Added to gross pay on every payroll run they cover, before statutory deductions.
            {monthlyTotal > 0 && (
              <> Recurring total: <strong className="text-slate-700">{fmt(monthlyTotal)}</strong> per run.</>
            )}
          </p>
        </div>
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setAdding((v) => !v)}>
          <Plus className="h-3.5 w-3.5" /> Add
        </Button>
      </CardHeader>
      <CardContent>
        {adding && (
          <div className="mb-4 p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Type</Label>
                <select
                  value={form.kind}
                  onChange={(e) => setForm((p) => ({ ...p, kind: e.target.value as "allowance" | "incentive" }))}
                  className="w-full mt-1 text-sm border rounded-lg px-2 py-2 bg-white"
                >
                  <option value="allowance">Allowance — ongoing entitlement</option>
                  <option value="incentive">Incentive — performance pay or bonus</option>
                </select>
              </div>
              <div>
                <Label className="text-xs">Name</Label>
                <Input
                  value={form.label}
                  onChange={(e) => setForm((p) => ({ ...p, label: e.target.value }))}
                  placeholder={form.kind === "allowance" ? "Travel allowance" : "Q3 sales incentive"}
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Amount per run</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.amount}
                  onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Frequency</Label>
                <select
                  value={form.recurring ? "recurring" : "once"}
                  onChange={(e) => setForm((p) => ({ ...p, recurring: e.target.value === "recurring" }))}
                  className="w-full mt-1 text-sm border rounded-lg px-2 py-2 bg-white"
                >
                  <option value="recurring">Every payroll run</option>
                  <option value="once">Once only</option>
                </select>
              </div>
              <div>
                <Label className="text-xs">Starts (optional)</Label>
                <Input
                  type="date"
                  value={form.effective_from}
                  onChange={(e) => setForm((p) => ({ ...p, effective_from: e.target.value }))}
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Ends (optional)</Label>
                <Input
                  type="date"
                  value={form.effective_to}
                  onChange={(e) => setForm((p) => ({ ...p, effective_to: e.target.value }))}
                  className="mt-1"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setAdding(false)} disabled={saving}>Cancel</Button>
              <Button size="sm" onClick={addComponent} disabled={saving}>
                {saving ? (<><Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> Saving…</>) : "Add component"}
              </Button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="py-6 text-center text-slate-400 text-sm">
            <Loader2 className="h-4 w-4 animate-spin inline mr-2" /> Loading…
          </div>
        ) : components.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">
            No allowances or incentives yet — this employee is paid basic salary only.
          </p>
        ) : (
          <div className="space-y-2">
            {components.map((c) => (
              <div
                key={c.id}
                className={`flex items-center justify-between gap-3 p-3 rounded-xl border ${
                  c.is_active && !c.consumed_by_item_id
                    ? "border-slate-200 bg-white"
                    : "border-slate-200 bg-slate-50 opacity-70"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-slate-800 text-sm">{c.label}</span>
                    <Badge
                      className={
                        c.kind === "incentive"
                          ? "bg-amber-100 text-amber-700 text-xs"
                          : "bg-indigo-100 text-indigo-700 text-xs"
                      }
                    >
                      {c.kind === "incentive" && <Sparkles className="h-3 w-3 inline mr-1" />}
                      {c.kind}
                    </Badge>
                    <Badge className="bg-slate-100 text-slate-600 text-xs">
                      {c.recurring ? "every run" : "one-off"}
                    </Badge>
                    {c.consumed_by_item_id && (
                      <Badge className="bg-emerald-100 text-emerald-700 text-xs">paid</Badge>
                    )}
                    {!c.is_active && (
                      <Badge className="bg-slate-200 text-slate-600 text-xs">inactive</Badge>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {c.effective_from || c.effective_to
                      ? `${c.effective_from ?? "any time"} → ${c.effective_to ?? "no end date"}`
                      : "No date limit"}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-sm font-semibold text-slate-900">{fmt(Number(c.amount))}</span>
                  <button
                    type="button"
                    aria-label={`Delete ${c.label}`}
                    title={c.consumed_by_item_id ? "Already paid — delete the payroll run to reverse it" : "Delete"}
                    onClick={() => removeComponent(c)}
                    disabled={removing === c.id}
                    className="p-1.5 rounded-lg text-slate-300 hover:text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
                  >
                    {removing === c.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function PayrollHistoryTable({
  items,
  fmt,
}: {
  items: PayrollItem[];
  fmt: (n: number, c?: string) => string;
}) {
  return (
    <Card className="rounded-2xl border-slate-200">
      <CardHeader className="pb-2">
        <CardTitle className="text-base text-slate-800">Payroll History</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <th className="px-4 py-3 font-medium text-slate-500">Period</th>
              <th className="px-4 py-3 font-medium text-slate-500">Basic</th>
              <th className="px-4 py-3 font-medium text-slate-500">Gross</th>
              <th className="px-4 py-3 font-medium text-slate-500">Deductions</th>
              <th className="px-4 py-3 font-medium text-slate-500">Net Pay</th>
              <th className="px-4 py-3 font-medium text-slate-500">Status</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-b last:border-0 hover:bg-slate-50">
                <td className="px-4 py-3 text-slate-700">
                  {item.payroll_runs
                    ? `${format(new Date(item.payroll_runs.period_start), "dd MMM")} – ${format(new Date(item.payroll_runs.period_end), "dd MMM yyyy")}`
                    : "—"}
                </td>
                <td className="px-4 py-3 text-slate-600 font-mono text-xs">{fmt(item.basic_salary)}</td>
                <td className="px-4 py-3 text-slate-600 font-mono text-xs">{fmt(item.gross_pay)}</td>
                <td className="px-4 py-3 text-red-600 font-mono text-xs">-{fmt(item.total_deductions)}</td>
                <td className="px-4 py-3 text-slate-900 font-semibold font-mono text-xs">{fmt(item.net_pay)}</td>
                <td className="px-4 py-3">
                  {item.payroll_runs && (
                    <Badge className={STATUS_COLORS[item.payroll_runs.status] ?? "bg-slate-100 text-slate-600"}>
                      {item.payroll_runs.status}
                    </Badge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

/* ─── Claims Tab ────────────────────────────────────────────────── */

function ClaimsTab({
  claims,
  loading,
  fmt,
}: {
  claims: Claim[];
  loading: boolean;
  fmt: (n: number, c?: string) => string;
}) {
  if (loading) return <LoadingSkeleton />;
  if (claims.length === 0) return <EmptyState icon={Receipt} message="No expense claims found" />;

  return (
    <Card className="rounded-2xl border-slate-200">
      <CardHeader className="pb-2">
        <CardTitle className="text-base text-slate-800">Expense Claims</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <th className="px-4 py-3 font-medium text-slate-500">Claim #</th>
              <th className="px-4 py-3 font-medium text-slate-500">Title</th>
              <th className="px-4 py-3 font-medium text-slate-500">Category</th>
              <th className="px-4 py-3 font-medium text-slate-500">Amount</th>
              <th className="px-4 py-3 font-medium text-slate-500">Status</th>
              <th className="px-4 py-3 font-medium text-slate-500">Date</th>
            </tr>
          </thead>
          <tbody>
            {claims.map((claim) => (
              <tr key={claim.id} className="border-b last:border-0 hover:bg-slate-50">
                <td className="px-4 py-3 font-mono text-xs text-indigo-600">{claim.claim_number}</td>
                <td className="px-4 py-3 text-slate-700">{claim.title}</td>
                <td className="px-4 py-3 text-slate-500 capitalize text-xs">
                  {claim.expense_category?.replace("_", " ") ?? "—"}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-700">
                  {fmt(claim.amount_claimed, claim.currency)}
                </td>
                <td className="px-4 py-3">
                  <Badge className={STATUS_COLORS[claim.status] ?? "bg-slate-100 text-slate-600"}>
                    {claim.status}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-slate-500 text-xs">
                  {format(new Date(claim.created_at), "dd MMM yyyy")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

/* ─── Leave Tab ─────────────────────────────────────────────────── */

function LeaveTab({ leaves, loading }: { leaves: LeaveRequest[]; loading: boolean }) {
  if (loading) return <LoadingSkeleton />;

  const balanceMap = new Map<string, { total: number; used: number }>();
  for (const l of leaves) {
    if (!balanceMap.has(l.leave_type)) balanceMap.set(l.leave_type, { total: 0, used: 0 });
    const entry = balanceMap.get(l.leave_type)!;
    entry.total += l.days;
    if (l.status === "approved") entry.used += l.days;
  }

  return (
    <div className="space-y-5">
      {/* Balance cards */}
      {balanceMap.size > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {Array.from(balanceMap.entries()).map(([type, { total, used }]) => (
            <Card key={type} className="rounded-2xl border-slate-200">
              <CardContent className="p-4 text-center">
                <div className="text-xs text-slate-400 uppercase tracking-wider font-medium capitalize">
                  {type.replace("_", " ")}
                </div>
                <div className="mt-1 text-2xl font-bold text-slate-800">{used}</div>
                <div className="text-xs text-slate-400">of {total} days requested</div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* History table */}
      <Card className="rounded-2xl border-slate-200">
        <CardHeader className="pb-2">
          <CardTitle className="text-base text-slate-800">Leave Requests</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {leaves.length === 0 ? (
            <EmptyState icon={Calendar} message="No leave requests found" />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="px-4 py-3 font-medium text-slate-500">Type</th>
                  <th className="px-4 py-3 font-medium text-slate-500">Period</th>
                  <th className="px-4 py-3 font-medium text-slate-500">Days</th>
                  <th className="px-4 py-3 font-medium text-slate-500">Reason</th>
                  <th className="px-4 py-3 font-medium text-slate-500">Status</th>
                </tr>
              </thead>
              <tbody>
                {leaves.map((l) => (
                  <tr key={l.id} className="border-b last:border-0 hover:bg-slate-50">
                    <td className="px-4 py-3 text-slate-700 capitalize">{l.leave_type.replace("_", " ")}</td>
                    <td className="px-4 py-3 text-slate-600 text-xs">
                      {format(new Date(l.start_date), "dd MMM")} – {format(new Date(l.end_date), "dd MMM yyyy")}
                    </td>
                    <td className="px-4 py-3 text-slate-800 font-semibold">{l.days}</td>
                    <td className="px-4 py-3 text-slate-500 max-w-[200px] truncate">{l.reason ?? "—"}</td>
                    <td className="px-4 py-3">
                      <Badge className={STATUS_COLORS[l.status] ?? "bg-slate-100 text-slate-600"}>
                        {l.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/* ─── Attendance Tab ────────────────────────────────────────────── */

function AttendanceTab({
  records,
  loading,
}: {
  records: AttendanceRecord[];
  loading: boolean;
}) {
  if (loading) return <LoadingSkeleton />;
  if (records.length === 0) return <EmptyState icon={Clock} message="No attendance records found" />;

  return (
    <Card className="rounded-2xl border-slate-200">
      <CardHeader className="pb-2">
        <CardTitle className="text-base text-slate-800">Recent Attendance</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <th className="px-4 py-3 font-medium text-slate-500">Date</th>
              <th className="px-4 py-3 font-medium text-slate-500">Clock In</th>
              <th className="px-4 py-3 font-medium text-slate-500">Clock Out</th>
              <th className="px-4 py-3 font-medium text-slate-500">Status</th>
              <th className="px-4 py-3 font-medium text-slate-500">Notes</th>
            </tr>
          </thead>
          <tbody>
            {records.map((rec) => (
              <tr key={rec.id} className="border-b last:border-0 hover:bg-slate-50">
                <td className="px-4 py-3 text-slate-700">
                  {format(new Date(rec.date), "dd MMM yyyy")}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-600">{rec.clock_in ?? "—"}</td>
                <td className="px-4 py-3 font-mono text-xs text-slate-600">{rec.clock_out ?? "—"}</td>
                <td className="px-4 py-3">
                  <Badge className={STATUS_COLORS[rec.status] ?? "bg-slate-100 text-slate-600"}>
                    {rec.status}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-slate-500 text-xs max-w-[200px] truncate">
                  {rec.notes ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

/* ─── Loading skeleton ──────────────────────────────────────────── */

function LoadingSkeleton() {
  return (
    <Card className="rounded-2xl border-slate-200">
      <CardContent className="p-6">
        <div className="space-y-3 animate-pulse">
          <div className="h-4 bg-slate-100 rounded w-1/3" />
          <div className="h-4 bg-slate-100 rounded w-2/3" />
          <div className="h-4 bg-slate-100 rounded w-1/2" />
          <div className="h-4 bg-slate-100 rounded w-3/4" />
        </div>
      </CardContent>
    </Card>
  );
}
