"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import Link from "next/link";
import {
  Users, Building2, CalendarCheck, FileText,
  Plus, Search, Check, X, Edit2, Trash2,
  UserCheck, UserX, Clock, ChevronDown, Wallet, Crown,
} from "lucide-react";
import { format } from "date-fns";
import { createClient } from "@/lib/supabase/client";
import { useCurrency } from "@/hooks/useCurrency";
import { CsvToolbar } from "@/components/ui/CsvToolbar";

interface Department { id: string; name: string }
interface Employee {
  id: string; employee_id: string; name: string; email: string | null; phone: string | null;
  department: string | null; department_id: string | null; position: string | null;
  employment_type: string; join_date: string | null; status: string; basic_salary: number;
  departments?: { id: string; name: string } | null;
}
interface AttendanceRecord {
  id: string; employee_id: string; date: string; clock_in: string | null; clock_out: string | null;
  status: string; notes: string | null; employees?: { id: string; name: string; employee_id: string } | null;
}
interface LeaveRequest {
  id: string; employee_id: string; leave_type: string; start_date: string; end_date: string;
  days: number; status: string; reason: string | null; approved_by: string | null;
  employees?: { id: string; name: string; employee_id: string } | null;
}

type Tab = "employees" | "departments" | "attendance" | "leave";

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
};

const EMPTY_EMPLOYEE = {
  name: "", email: "", phone: "", department_id: "", position: "",
  employment_type: "full_time", join_date: "", basic_salary: 0, status: "active",
};

export function HrmDashboardView() {
  const [tab, setTab] = useState<Tab>("employees");

  // Employees
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [empSearch, setEmpSearch] = useState("");
  const [empForm, setEmpForm] = useState<typeof EMPTY_EMPLOYEE>(EMPTY_EMPLOYEE);
  const [showEmpForm, setShowEmpForm] = useState(false);
  const [editingEmp, setEditingEmp] = useState<string | null>(null);

  // Attendance
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [attDate, setAttDate] = useState(format(new Date(), "yyyy-MM-dd"));

  // Leave
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  // Solo workflow: every new leave entry is recorded as "approved" right
  // away, so the dashboard defaults to that filter instead of "pending".
  const [leaveFilter, setLeaveFilter] = useState("approved");

  // Departments form. `head_employee_id` was deliberately removed in the
  // OPC simplification pass — solo founders are the head of every
  // department by default and the previous select sent empty strings that
  // crashed the UUID column.
  const [deptForm, setDeptForm] = useState({ name: "" });
  const [showDeptForm, setShowDeptForm] = useState(false);

  // Settings & monthly payroll cost (drive header KPIs and tab visibility)
  const [trackAttendance, setTrackAttendance] = useState(false);
  const [monthlyPayroll, setMonthlyPayroll] = useState<number | null>(null);

  const [loading, setLoading] = useState(false);
  const currency = useCurrency();
  const supabase = createClient();

  const fetchEmployees = useCallback(async () => {
    const res = await fetch("/api/hrm/employees");
    if (res.ok) setEmployees(await res.json());
  }, []);

  const fetchDepartments = useCallback(async () => {
    const res = await fetch("/api/hrm/departments");
    if (res.ok) setDepartments(await res.json());
  }, []);

  // Latest completed payroll run for the "Monthly payroll cost" KPI. Falls
  // back to 0 if the user hasn't run payroll yet.
  const fetchMonthlyPayroll = useCallback(async () => {
    try {
      const res = await fetch("/api/payroll/runs");
      if (!res.ok) return;
      const runs: Array<{ status: string; total_net?: number; total_gross?: number; period_end: string }> =
        await res.json();
      const latest = runs
        .filter((r) => r.status === "completed")
        .sort((a, b) => (a.period_end < b.period_end ? 1 : -1))[0];
      setMonthlyPayroll(latest ? Number(latest.total_net ?? latest.total_gross ?? 0) : 0);
    } catch {
      setMonthlyPayroll(0);
    }
  }, []);

  // automation_settings.track_attendance — default OFF in OPC (a solo
  // founder doesn't punch a clock for themselves). Becomes useful once the
  // user hires hourly staff (F&B, retail).
  const fetchSettings = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase
      .from("user_profiles")
      .select("automation_settings")
      .eq("id", user.id)
      .maybeSingle();
    const settings = (data?.automation_settings as Record<string, unknown> | null) ?? {};
    setTrackAttendance(settings.track_attendance === true);
  }, [supabase]);

  const fetchAttendance = useCallback(async (date: string) => {
    const res = await fetch(`/api/hrm/attendance?date=${date}`);
    if (res.ok) setAttendance(await res.json());
  }, []);

  const fetchLeave = useCallback(async (status: string) => {
    const res = await fetch(`/api/hrm/leave?status=${status}`);
    if (res.ok) setLeaves(await res.json());
  }, []);

  useEffect(() => {
    fetchEmployees();
    fetchDepartments();
    fetchMonthlyPayroll();
    fetchSettings();
  }, [fetchEmployees, fetchDepartments, fetchMonthlyPayroll, fetchSettings]);

  useEffect(() => {
    if (tab === "attendance") fetchAttendance(attDate);
  }, [tab, attDate, fetchAttendance]);

  useEffect(() => {
    if (tab === "leave") fetchLeave(leaveFilter);
  }, [tab, leaveFilter, fetchLeave]);

  async function saveEmployee() {
    setLoading(true);
    try {
      const url = editingEmp ? `/api/hrm/employees/${editingEmp}` : "/api/hrm/employees";
      const method = editingEmp ? "PATCH" : "POST";
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(empForm) });
      if (!res.ok) throw new Error((await res.json()).error);
      toast.success(editingEmp ? "Employee updated" : "Employee added");
      setShowEmpForm(false);
      setEditingEmp(null);
      setEmpForm(EMPTY_EMPLOYEE);
      fetchEmployees();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setLoading(false);
    }
  }

  async function deleteEmployee(id: string) {
    if (!confirm("Delete this employee?")) return;
    const res = await fetch(`/api/hrm/employees/${id}`, { method: "DELETE" });
    if (res.ok) { toast.success("Deleted"); fetchEmployees(); }
    else toast.error("Failed to delete");
  }

  async function saveDepartment() {
    setLoading(true);
    try {
      const res = await fetch("/api/hrm/departments", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(deptForm),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      toast.success("Department created");
      setShowDeptForm(false);
      setDeptForm({ name: "" });
      fetchDepartments();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  // OPC convenience: pre-populates an "owner" employee record using the
  // user's profile name + email, so payroll can run on themselves without
  // a manual full-form entry. Idempotent — bails if a `self`-typed record
  // already exists.
  async function addSelfEmployee() {
    if (employees.some((e) => e.employment_type === "self")) {
      toast.info("You already have an owner record");
      return;
    }
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not signed in");
      const { data: profile } = await supabase
        .from("user_profiles")
        .select("full_name, company_name")
        .eq("id", user.id)
        .maybeSingle();
      const name = (profile?.full_name as string | null) || user.email?.split("@")[0] || "Owner";
      const res = await fetch("/api/hrm/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email: user.email ?? null,
          employment_type: "self",
          status: "active",
          join_date: new Date().toISOString().slice(0, 10),
          basic_salary: 0,
          position: "Owner",
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      toast.success("Added you as an owner. Set your salary in Edit.");
      fetchEmployees();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  async function toggleAttendanceTracking() {
    const next = !trackAttendance;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data: existing } = await supabase
      .from("user_profiles")
      .select("automation_settings")
      .eq("id", user.id)
      .maybeSingle();
    const merged = {
      ...((existing?.automation_settings as Record<string, unknown>) ?? {}),
      track_attendance: next,
    };
    await supabase
      .from("user_profiles")
      .upsert({ id: user.id, automation_settings: merged }, { onConflict: "id" });
    setTrackAttendance(next);
    toast.success(next ? "Attendance tracking enabled" : "Attendance tracking disabled");
    if (!next && tab === "attendance") setTab("employees");
  }

  async function markAttendance(employeeId: string, status: string) {
    const res = await fetch("/api/hrm/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        employee_id: employeeId,
        date: attDate,
        status,
        clock_in: status === "present" ? format(new Date(), "HH:mm") : null,
      }),
    });
    if (res.ok) { toast.success("Attendance marked"); fetchAttendance(attDate); }
    else toast.error("Failed to mark attendance");
  }

  // OPC: only "cancelled" is a meaningful transition. We keep the function
  // narrow so future TS callers can't reintroduce a reject path.
  async function cancelLeave(id: string) {
    const res = await fetch(`/api/hrm/leave/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "cancelled" }),
    });
    if (res.ok) { toast.success("Leave cancelled"); fetchLeave(leaveFilter); }
    else toast.error("Failed to update");
  }

  const filteredEmployees = employees.filter((e) =>
    e.name.toLowerCase().includes(empSearch.toLowerCase()) ||
    e.employee_id.toLowerCase().includes(empSearch.toLowerCase()) ||
    (e.position ?? "").toLowerCase().includes(empSearch.toLowerCase())
  );

  // OPC: hide Departments tab until the user actually has a team to group.
  // 1 employee = no need for departments. Once they hire a 2nd person it
  // starts being useful as a cost-center / payroll-grouping concept.
  const showDepartmentsTab = employees.length >= 2;
  const showAttendanceTab = trackAttendance;
  const hasSelfEmployee = useMemo(
    () => employees.some((e) => e.employment_type === "self"),
    [employees],
  );

  const tabs = useMemo(() => {
    const all: { key: Tab; label: string; icon: React.ElementType }[] = [
      { key: "employees", label: "Employees", icon: Users },
      { key: "departments", label: "Departments", icon: Building2 },
      { key: "attendance", label: "Attendance", icon: CalendarCheck },
      { key: "leave", label: "Time Off", icon: FileText },
    ];
    return all.filter((t) => {
      if (t.key === "departments") return showDepartmentsTab;
      if (t.key === "attendance") return showAttendanceTab;
      return true;
    });
  }, [showDepartmentsTab, showAttendanceTab]);

  // If a tab vanishes (e.g. user disabled attendance, or removed staff so
  // departments hides), bounce back to "employees" instead of rendering
  // an empty body.
  useEffect(() => {
    if (!tabs.some((t) => t.key === tab)) setTab("employees");
  }, [tabs, tab]);

  const activeCount = employees.filter((e) => e.status === "active").length;
  const formattedPayroll = useMemo(() => {
    if (monthlyPayroll === null) return "—";
    return Number(monthlyPayroll).toLocaleString(undefined, {
      style: "currency",
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    });
  }, [monthlyPayroll, currency]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="crm-shell rounded-2xl p-5">
        <h1 className="crm-title text-2xl font-semibold text-slate-900">Personnel & Payroll</h1>
        <p className="mt-1 text-sm text-slate-500">Track yourself and any staff you hire — for payroll and bookkeeping.</p>
        <div className="mt-4 flex gap-4 flex-wrap items-center">
          <div className="flex items-center gap-2 text-sm">
            <UserCheck className="h-4 w-4 text-green-600" />
            <span className="font-semibold text-slate-800">{activeCount}</span>
            <span className="text-slate-500">Active</span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Wallet className="h-4 w-4 text-emerald-600" />
            <span className="font-semibold text-slate-800">{formattedPayroll}</span>
            <span className="text-slate-500">Last payroll net</span>
          </div>
          <div className="flex-1" />
          <button
            onClick={toggleAttendanceTracking}
            className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${
              trackAttendance
                ? "bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100"
                : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
            }`}
            title="Toggle attendance tracking. Off by default for solo founders; turn on if you have hourly staff."
          >
            <Clock className="h-3.5 w-3.5 inline mr-1.5" />
            Attendance: {trackAttendance ? "On" : "Off"}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-100 rounded-xl p-1">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all flex-1 justify-center ${
              tab === key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Employees Tab */}
      {tab === "employees" && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input placeholder="Search employees..." className="pl-9" value={empSearch} onChange={(e) => setEmpSearch(e.target.value)} />
            </div>
            <CsvToolbar
              exportFilename="employees.csv"
              importUrl="/api/hrm/employees/import"
              onExport={async () => {
                const res = await fetch("/api/hrm/employees");
                const data: Employee[] = res.ok ? await res.json() : [];
                return data.map((e) => ({
                  employee_id: e.employee_id,
                  name: e.name,
                  email: e.email ?? "",
                  phone: e.phone ?? "",
                  department: e.departments?.name ?? e.department ?? "",
                  position: e.position ?? "",
                  employment_type: e.employment_type,
                  join_date: e.join_date ?? "",
                  basic_salary: e.basic_salary,
                  status: e.status,
                }));
              }}
              onImportSuccess={() => fetchEmployees()}
            />
            {!hasSelfEmployee && (
              <Button
                variant="outline"
                onClick={addSelfEmployee}
                disabled={loading}
                title="Create an employee record for yourself so you can run payroll on yourself (director's fee, EPF, SOCSO)."
              >
                <Crown className="h-4 w-4 mr-1.5 text-amber-500" /> Pay yourself
              </Button>
            )}
            <Button onClick={() => { setShowEmpForm(true); setEditingEmp(null); setEmpForm(EMPTY_EMPLOYEE); }}>
              <Plus className="h-4 w-4 mr-1.5" /> Add Employee
            </Button>
          </div>

          {showEmpForm && (
            <Card className="border-indigo-200 bg-indigo-50/50">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">{editingEmp ? "Edit Employee" : "New Employee"}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Full Name *</Label>
                    <Input value={empForm.name} onChange={(e) => setEmpForm((p) => ({ ...p, name: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <Label>Email</Label>
                    <Input type="email" value={empForm.email} onChange={(e) => setEmpForm((p) => ({ ...p, email: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <Label>Phone</Label>
                    <Input value={empForm.phone} onChange={(e) => setEmpForm((p) => ({ ...p, phone: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <Label>Position</Label>
                    <Input value={empForm.position} onChange={(e) => setEmpForm((p) => ({ ...p, position: e.target.value }))} />
                  </div>
                  {departments.length > 0 && (
                    <div className="space-y-1">
                      <Label>Department</Label>
                      <select
                        className="w-full border border-input bg-background rounded-md px-3 py-2 text-sm"
                        value={empForm.department_id}
                        onChange={(e) => setEmpForm((p) => ({ ...p, department_id: e.target.value }))}
                      >
                        <option value="">No Department</option>
                        {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                      </select>
                    </div>
                  )}
                  <div className="space-y-1">
                    <Label>Employment Type</Label>
                    <select
                      className="w-full border border-input bg-background rounded-md px-3 py-2 text-sm"
                      value={empForm.employment_type}
                      onChange={(e) => setEmpForm((p) => ({ ...p, employment_type: e.target.value }))}
                    >
                      <option value="full_time">Full Time</option>
                      <option value="part_time">Part Time</option>
                      <option value="contract">Contract</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Join Date</Label>
                    <Input type="date" value={empForm.join_date} onChange={(e) => setEmpForm((p) => ({ ...p, join_date: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <Label>Basic Salary</Label>
                    <Input type="number" value={empForm.basic_salary} onChange={(e) => setEmpForm((p) => ({ ...p, basic_salary: Number(e.target.value) }))} />
                  </div>
                </div>
                <div className="flex gap-2 pt-1">
                  <Button onClick={saveEmployee} disabled={loading || !empForm.name}>
                    <Check className="h-4 w-4 mr-1" /> Save
                  </Button>
                  <Button variant="ghost" onClick={() => { setShowEmpForm(false); setEditingEmp(null); }}>
                    <X className="h-4 w-4 mr-1" /> Cancel
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="p-0">
              {filteredEmployees.length === 0 ? (
                <div className="text-center py-12 text-slate-400">
                  <Users className="h-10 w-10 mx-auto mb-2 opacity-40" />
                  <p>No employees found</p>
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left">
                      <th className="px-4 py-3 font-medium text-slate-500">Employee</th>
                      <th className="px-4 py-3 font-medium text-slate-500">Department</th>
                      <th className="px-4 py-3 font-medium text-slate-500">Type</th>
                      <th className="px-4 py-3 font-medium text-slate-500">Salary</th>
                      <th className="px-4 py-3 font-medium text-slate-500">Status</th>
                      <th className="px-4 py-3 font-medium text-slate-500 w-20"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEmployees.map((emp) => {
                      const isSelf = emp.employment_type === "self";
                      return (
                      <tr key={emp.id} className="border-b last:border-0 hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <Link href={`/dashboard/hrm/employees/${emp.id}`} className="group">
                            <div className="font-medium text-slate-900 group-hover:text-indigo-600 transition-colors flex items-center gap-2">
                              {emp.name}
                              {isSelf && (
                                <Badge className="bg-amber-100 text-amber-700 text-[10px] font-semibold uppercase tracking-wide">
                                  <Crown className="h-3 w-3 inline mr-0.5" />Owner
                                </Badge>
                              )}
                            </div>
                            <div className="text-xs text-slate-400">{emp.employee_id} {emp.position ? `· ${emp.position}` : ""}</div>
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{emp.departments?.name ?? emp.department ?? "—"}</td>
                        <td className="px-4 py-3 text-slate-500 capitalize">
                          {isSelf ? "Self" : emp.employment_type.replace("_", " ")}
                        </td>
                        <td className="px-4 py-3 text-slate-700 font-mono">
                          {Number(emp.basic_salary).toLocaleString("en-MY", { style: "currency", currency: "MYR" })}
                        </td>
                        <td className="px-4 py-3">
                          <Badge className={STATUS_COLORS[emp.status] ?? ""}>{emp.status}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-1">
                            <button
                              onClick={() => {
                                setEditingEmp(emp.id);
                                setEmpForm({
                                  name: emp.name, email: emp.email ?? "", phone: emp.phone ?? "",
                                  department_id: emp.department_id ?? "", position: emp.position ?? "",
                                  employment_type: emp.employment_type, join_date: emp.join_date ?? "",
                                  basic_salary: emp.basic_salary, status: emp.status,
                                });
                                setShowEmpForm(true);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                            {!isSelf && (
                              <button
                                onClick={() => deleteEmployee(emp.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                                title="Delete"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Departments Tab */}
      {tab === "departments" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => setShowDeptForm(true)}>
              <Plus className="h-4 w-4 mr-1.5" /> Add Department
            </Button>
          </div>

          {showDeptForm && (
            <Card className="border-indigo-200 bg-indigo-50/50">
              <CardContent className="pt-5 space-y-3">
                <div className="space-y-1">
                  <Label>Department Name *</Label>
                  <Input
                    value={deptForm.name}
                    onChange={(e) => setDeptForm({ name: e.target.value })}
                    placeholder="e.g. Sales, Operations, R&amp;D"
                  />
                  <p className="text-[11px] text-slate-400">
                    Departments are used to group staff for payroll cost reports. As the owner you&apos;re the
                    head of every department by default — no manager assignment needed.
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button onClick={saveDepartment} disabled={loading || !deptForm.name.trim()}>
                    <Check className="h-4 w-4 mr-1" /> Save
                  </Button>
                  <Button variant="ghost" onClick={() => setShowDeptForm(false)}>
                    <X className="h-4 w-4 mr-1" /> Cancel
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {departments.map((dept) => {
              const headCount = employees.filter((e) => e.department_id === dept.id && e.status === "active").length;
              return (
                <Card key={dept.id} className="border-slate-200 rounded-2xl">
                  <CardContent className="p-5">
                    <div className="flex items-start justify-between mb-3">
                      <div className="w-10 h-10 rounded-xl bg-indigo-100 flex items-center justify-center">
                        <Building2 className="h-5 w-5 text-indigo-600" />
                      </div>
                      <Badge className="bg-slate-100 text-slate-600">{headCount} staff</Badge>
                    </div>
                    <div className="font-semibold text-slate-900">{dept.name}</div>
                  </CardContent>
                </Card>
              );
            })}
            {departments.length === 0 && (
              <div className="col-span-full text-center py-12 text-slate-400">
                <Building2 className="h-10 w-10 mx-auto mb-2 opacity-40" />
                <p>No departments yet</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Attendance Tab */}
      {tab === "attendance" && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="space-y-1">
              <Label>Date</Label>
              <Input
                type="date"
                value={attDate}
                max={format(new Date(), "yyyy-MM-dd")}
                onChange={(e) => setAttDate(e.target.value)}
                className="w-44"
              />
            </div>
          </div>

          <Card>
            <CardContent className="p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="px-4 py-3 font-medium text-slate-500 text-left">Employee</th>
                    <th className="px-4 py-3 font-medium text-slate-500 text-left">Clock In</th>
                    <th className="px-4 py-3 font-medium text-slate-500 text-left">Clock Out</th>
                    <th className="px-4 py-3 font-medium text-slate-500 text-left">Status</th>
                    <th className="px-4 py-3 font-medium text-slate-500 text-left">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.filter((e) => e.status === "active").map((emp) => {
                    const rec = attendance.find((a) => a.employee_id === emp.id);
                    return (
                      <tr key={emp.id} className="border-b last:border-0 hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{emp.name}</div>
                          <div className="text-xs text-slate-400">{emp.employee_id}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 font-mono text-xs">{rec?.clock_in ?? "—"}</td>
                        <td className="px-4 py-3 text-slate-600 font-mono text-xs">{rec?.clock_out ?? "—"}</td>
                        <td className="px-4 py-3">
                          {rec ? (
                            <Badge className={STATUS_COLORS[rec.status] ?? ""}>{rec.status}</Badge>
                          ) : (
                            <span className="text-slate-400 text-xs">Not marked</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-1.5">
                            <button onClick={() => markAttendance(emp.id, "present")} className="text-xs px-2 py-1 rounded-lg bg-green-50 text-green-700 hover:bg-green-100">
                              <UserCheck className="h-3 w-3 inline mr-1" />Present
                            </button>
                            <button onClick={() => markAttendance(emp.id, "absent")} className="text-xs px-2 py-1 rounded-lg bg-red-50 text-red-700 hover:bg-red-100">
                              <UserX className="h-3 w-3 inline mr-1" />Absent
                            </button>
                            <button onClick={() => markAttendance(emp.id, "late")} className="text-xs px-2 py-1 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100">
                              <Clock className="h-3 w-3 inline mr-1" />Late
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Time Off Tab */}
      {tab === "leave" && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
              {["approved", "cancelled"].map((s) => (
                <button
                  key={s}
                  onClick={() => setLeaveFilter(s)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-all ${
                    leaveFilter === s ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {s === "approved" ? "Recorded" : "Cancelled"}
                </button>
              ))}
            </div>
            <div className="flex-1" />
          </div>

          <LeaveRequestForm employees={employees} onSaved={() => fetchLeave(leaveFilter)} />

          <Card>
            <CardContent className="p-0">
              {leaves.length === 0 ? (
                <div className="text-center py-12 text-slate-400">
                  <FileText className="h-10 w-10 mx-auto mb-2 opacity-40" />
                  <p>No {leaveFilter === "approved" ? "recorded" : leaveFilter} time off</p>
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="px-4 py-3 font-medium text-slate-500 text-left">Employee</th>
                      <th className="px-4 py-3 font-medium text-slate-500 text-left">Type</th>
                      <th className="px-4 py-3 font-medium text-slate-500 text-left">Period</th>
                      <th className="px-4 py-3 font-medium text-slate-500 text-left">Days</th>
                      <th className="px-4 py-3 font-medium text-slate-500 text-left">Reason</th>
                      <th className="px-4 py-3 font-medium text-slate-500 text-left">Status</th>
                      {leaveFilter === "approved" && <th className="px-4 py-3 w-24"></th>}
                    </tr>
                  </thead>
                  <tbody>
                    {leaves.map((leave) => (
                      <tr key={leave.id} className="border-b last:border-0 hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{leave.employees?.name ?? "—"}</div>
                          <div className="text-xs text-slate-400">{leave.employees?.employee_id}</div>
                        </td>
                        <td className="px-4 py-3 capitalize text-slate-600">{leave.leave_type}</td>
                        <td className="px-4 py-3 text-slate-600 text-xs">
                          {leave.start_date} → {leave.end_date}
                        </td>
                        <td className="px-4 py-3 text-slate-700 font-semibold">{leave.days}</td>
                        <td className="px-4 py-3 text-slate-500 max-w-[200px] truncate">{leave.reason ?? "—"}</td>
                        <td className="px-4 py-3">
                          <Badge className={STATUS_COLORS[leave.status] ?? ""}>
                            {leave.status === "approved" ? "recorded" : leave.status}
                          </Badge>
                        </td>
                        {leaveFilter === "approved" && (
                          <td className="px-4 py-3">
                            <button
                              onClick={() => cancelLeave(leave.id)}
                              className="p-1.5 rounded-lg bg-slate-50 text-slate-600 hover:bg-slate-100"
                              title="Cancel time off entry"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

function LeaveRequestForm({ employees, onSaved }: { employees: Employee[]; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    employee_id: "", leave_type: "annual", start_date: "", end_date: "", reason: "",
  });
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!form.employee_id || !form.start_date || !form.end_date) {
      toast.error("Please fill in required fields");
      return;
    }
    setSaving(true);
    // Server recomputes `days` excluding weekends + public holidays. We send
    // a rough calendar count as a fallback for the unlikely case the server
    // can't determine the company country.
    const start = new Date(form.start_date);
    const end = new Date(form.end_date);
    const days = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);
    const res = await fetch("/api/hrm/leave", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, days }),
    });
    setSaving(false);
    if (res.ok) {
      toast.success("Time off recorded");
      setOpen(false);
      setForm({ employee_id: "", leave_type: "annual", start_date: "", end_date: "", reason: "" });
      onSaved();
    } else {
      toast.error("Failed to save");
    }
  }

  if (!open) return (
    <Button variant="outline" onClick={() => setOpen(true)} className="w-full border-dashed">
      <Plus className="h-4 w-4 mr-1.5" /> Record Time Off
      <ChevronDown className="h-4 w-4 ml-auto" />
    </Button>
  );

  return (
    <Card className="border-indigo-200 bg-indigo-50/50">
      <CardContent className="pt-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label>Employee *</Label>
            <select
              className="w-full border border-input bg-background rounded-md px-3 py-2 text-sm"
              value={form.employee_id}
              onChange={(e) => setForm((p) => ({ ...p, employee_id: e.target.value }))}
            >
              <option value="">Select employee</option>
              {employees.filter((e) => e.status === "active").map((e) => (
                <option key={e.id} value={e.id}>{e.name}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label>Leave Type</Label>
            <select
              className="w-full border border-input bg-background rounded-md px-3 py-2 text-sm"
              value={form.leave_type}
              onChange={(e) => setForm((p) => ({ ...p, leave_type: e.target.value }))}
            >
              <option value="annual">Annual</option>
              <option value="sick">Sick</option>
              <option value="unpaid">Unpaid</option>
              <option value="maternity">Maternity</option>
              <option value="paternity">Paternity</option>
              <option value="emergency">Emergency</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label>Start Date *</Label>
            <Input type="date" value={form.start_date} onChange={(e) => setForm((p) => ({ ...p, start_date: e.target.value }))} />
          </div>
          <div className="space-y-1">
            <Label>End Date *</Label>
            <Input type="date" value={form.end_date} min={form.start_date} onChange={(e) => setForm((p) => ({ ...p, end_date: e.target.value }))} />
          </div>
          <div className="col-span-2 space-y-1">
            <Label>Reason</Label>
            <Input value={form.reason} onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))} placeholder="Optional reason" />
          </div>
        </div>
        <div className="flex gap-2">
          <Button onClick={submit} disabled={saving}><Check className="h-4 w-4 mr-1" /> Record</Button>
          <Button variant="ghost" onClick={() => setOpen(false)}><X className="h-4 w-4 mr-1" /> Cancel</Button>
        </div>
      </CardContent>
    </Card>
  );
}
