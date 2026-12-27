"use client";

import { useState, useEffect, useCallback } from "react";
import { useCurrency } from "@/hooks/useCurrency";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import Link from "next/link";
import {
  ArrowLeft, Receipt, CheckCircle, XCircle, Clock,
  DollarSign, FileText, Loader2, Send, Image as ImageIcon,
  ExternalLink, ShoppingBag, CalendarDays, Tag, MapPin,
  Pencil, Lock, Wallet, Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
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
import { createClient } from "@/lib/supabase/client";

interface ClaimEvent {
  id: string;
  event_type: string;
  from_status?: string;
  to_status?: string;
  notes?: string;
  created_at: string;
}

interface ClaimLine {
  id: string;
  description: string;
  qty: number;
  unit_price: number;
  amount: number;
  notes?: string;
}

interface ClaimSettlement {
  id: string;
  settlement_type: string;
  amount: number;
  currency: string;
  payment_method?: string;
  reference?: string;
  settled_at: string;
}

interface Claim {
  id: string;
  claim_number: string;
  claim_type: string;
  status: string;
  title: string;
  description?: string;
  claim_reason: string;
  claimant_name?: string;
  claimant_email?: string;
  amount_claimed: number;
  amount_approved?: number;
  currency: string;
  reference_type?: string;
  reference_id?: string;
  receipt_image_url?: string;
  merchant_name?: string;
  expense_date?: string;
  expense_category?: string;
  submitted_by?: string;
  approved_by?: string;
  submitted_at?: string;
  approved_at?: string;
  settled_at?: string;
  internal_notes?: string;
  created_at: string;
  employee_id?: string | null;
  reimbursement_method?: "direct" | "payroll" | string;
  payroll_item_id?: string | null;
  claim_lines: ClaimLine[];
  claim_events: ClaimEvent[];
  claim_settlements: ClaimSettlement[];
}

// Solo workflow: only two meaningful states on the happy path. Older claims
// may still carry `submitted` / `under_review` / `approved` for historical
// reasons; they all funnel into "Settle" or "Cancel" actions.
const STATUS_STEPS = ["draft", "settled"];

const STATUS_COLOR: Record<string, string> = {
  draft:        "bg-slate-100 text-slate-600",
  submitted:    "bg-blue-100 text-blue-700",
  under_review: "bg-amber-100 text-amber-700",
  approved:     "bg-green-100 text-green-700",
  rejected:     "bg-red-100 text-red-600",
  settled:      "bg-emerald-100 text-emerald-700",
  cancelled:    "bg-slate-100 text-slate-400",
};

const CATEGORY_COLOR: Record<string, string> = {
  meals:           "bg-orange-50 text-orange-700 border-orange-200",
  transport:       "bg-sky-50 text-sky-700 border-sky-200",
  accommodation:   "bg-violet-50 text-violet-700 border-violet-200",
  office_supplies: "bg-slate-50 text-slate-700 border-slate-200",
  entertainment:   "bg-pink-50 text-pink-700 border-pink-200",
  training:        "bg-indigo-50 text-indigo-700 border-indigo-200",
  medical:         "bg-red-50 text-red-700 border-red-200",
  mileage:         "bg-teal-50 text-teal-700 border-teal-200",
  communication:   "bg-cyan-50 text-cyan-700 border-cyan-200",
  other:           "bg-gray-50 text-gray-600 border-gray-200",
};

// Deterministic colour for user-defined categories so each one renders
// consistently without us needing to hard-code every possible value.
const CUSTOM_CATEGORY_PALETTE = [
  "bg-amber-50 text-amber-700 border-amber-200",
  "bg-lime-50 text-lime-700 border-lime-200",
  "bg-emerald-50 text-emerald-700 border-emerald-200",
  "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200",
  "bg-purple-50 text-purple-700 border-purple-200",
  "bg-blue-50 text-blue-700 border-blue-200",
];

function colorForCategory(cat: string): string {
  if (CATEGORY_COLOR[cat]) return CATEGORY_COLOR[cat];
  let hash = 0;
  for (let i = 0; i < cat.length; i++) {
    hash = (hash * 31 + cat.charCodeAt(i)) >>> 0;
  }
  return CUSTOM_CATEGORY_PALETTE[hash % CUSTOM_CATEGORY_PALETTE.length];
}

// Solo workflow: the only actions a one-person operator needs are "settle"
// (mark paid / reimbursed) or "cancel". Legacy intermediate states all expose
// the same two actions so old data can be wound down.
const SETTLE_ACTIONS = [
  { label: "Settle", to: "settled", color: "bg-emerald-600 hover:bg-emerald-700" },
  { label: "Cancel", to: "cancelled", color: "bg-slate-500 hover:bg-slate-600" },
];
const NEXT_ACTIONS: Record<string, { label: string; to: string; color: string }[]> = {
  draft:        SETTLE_ACTIONS,
  submitted:    SETTLE_ACTIONS,
  under_review: SETTLE_ACTIONS,
  approved:     SETTLE_ACTIONS,
  rejected:     [],
  settled:      [],
  cancelled:    [],
};

export function ExpenseClaimDetailView({ claimId }: { claimId: string }) {
  const router = useRouter();
  const currency = useCurrency();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [claim, setClaim] = useState<Claim | null>(null);
  const [loading, setLoading] = useState(true);
  const [transitioning, setTransitioning] = useState(false);
  const [actionNotes, setActionNotes] = useState("");
  const [settleModal, setSettleModal] = useState(false);
  const [settleForm, setSettleForm] = useState({
    settlement_type: "reimbursement",
    amount: "",
    payment_method: "bank_transfer",
    reference: "",
    notes: "",
  });
  const [settling, setSettling] = useState(false);
  const [imagePreview, setImagePreview] = useState(false);
  const [editModal, setEditModal] = useState(false);
  const [editForm, setEditForm] = useState({
    title: "",
    amount_claimed: "",
    expense_date: "",
    expense_category: "",
    description: "",
    merchant_name: "",
    employee_id: "",
    reimbursement_method: "payroll" as "payroll" | "direct",
  });
  const [editing, setEditing] = useState(false);
  const [employeesList, setEmployeesList] = useState<
    { id: string; name: string; employee_id: string }[]
  >([]);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/claims/${claimId}`);
    if (res.ok) setClaim(await res.json());
    setLoading(false);
  }, [claimId]);

  useEffect(() => { load(); }, [load]);

  // Load employees once for the edit dropdown. Same active-only filter
  // as the create form so the two stay consistent.
  useEffect(() => {
    async function loadEmployees() {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("employees")
        .select("id, name, employee_id")
        .eq("user_id", user.id)
        .eq("status", "active")
        .order("name");
      if (data) setEmployeesList(data);
    }
    loadEmployees();
  }, []);

  function openEdit() {
    if (!claim) return;
    setEditForm({
      title: claim.title || "",
      amount_claimed: String(claim.amount_claimed ?? ""),
      expense_date: claim.expense_date || "",
      expense_category: claim.expense_category || "",
      description: claim.description || "",
      merchant_name: claim.merchant_name || "",
      employee_id: claim.employee_id || "",
      reimbursement_method:
        claim.reimbursement_method === "direct" ? "direct" : "payroll",
    });
    setEditModal(true);
  }

  async function saveEdit() {
    if (!editForm.title.trim()) {
      toast.error("Title is required");
      return;
    }
    if (!editForm.amount_claimed || Number(editForm.amount_claimed) <= 0) {
      toast.error("Amount is required");
      return;
    }
    if (editForm.reimbursement_method === "payroll" && !editForm.employee_id) {
      toast.error("Pick an employee — required for payroll reimbursement");
      return;
    }

    setEditing(true);
    const res = await fetch(`/api/claims/${claimId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: editForm.title.trim(),
        amount_claimed: parseFloat(editForm.amount_claimed) || 0,
        expense_date: editForm.expense_date || null,
        expense_category: editForm.expense_category || null,
        description: editForm.description || null,
        merchant_name: editForm.merchant_name || null,
        employee_id: editForm.employee_id || null,
        reimbursement_method: editForm.reimbursement_method,
      }),
    });
    setEditing(false);

    if (res.ok) {
      toast.success("Claim updated");
      setEditModal(false);
      load();
    } else {
      const e = await res.json().catch(() => ({ error: "Update failed" }));
      toast.error(e.error || "Update failed");
    }
  }

  async function transition(to: string) {
    setTransitioning(true);
    const res = await fetch(`/api/claims/${claimId}/transition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to_status: to, notes: actionNotes }),
    });
    setTransitioning(false);
    if (res.ok) {
      toast.success(`Claim ${to.replace("_", " ")}`);
      setActionNotes("");
      load();
    } else {
      const e = await res.json();
      toast.error(e.error || "Action failed");
    }
  }

  async function settle() {
    setSettling(true);
    const res = await fetch(`/api/claims/${claimId}/settle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...settleForm,
        amount: parseFloat(settleForm.amount) || claim?.amount_approved || claim?.amount_claimed,
      }),
    });
    setSettling(false);
    if (res.ok) {
      toast.success("Expense reimbursed");
      setSettleModal(false);
      load();
    } else {
      const e = await res.json();
      toast.error(e.error || "Settlement failed");
    }
  }

  if (loading) {
    return <div className="flex items-center gap-2 text-slate-500 p-8"><Loader2 className="h-4 w-4 animate-spin" />Loading…</div>;
  }
  if (!claim) {
    return <div className="text-slate-500 p-8">Expense claim not found.</div>;
  }

  const actions = NEXT_ACTIONS[claim.status] || [];
  const currentStepIdx = STATUS_STEPS.indexOf(claim.status);

  // Mirror the server-side rule in /api/claims/[id] PATCH so the UI
  // never offers Edit when the API would 423. Includes payroll
  // linkage as a hard lock — once the claim is folded into a payslip
  // we can't let the amount drift.
  const isPaidViaPayroll = !!claim.payroll_item_id;
  const isLocked =
    isPaidViaPayroll ||
    ["settled", "cancelled", "rejected"].includes(claim.status);
  const isPayrollMode = claim.reimbursement_method === "payroll";

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Back */}
      <Link href="/dashboard/expense-claims" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 transition-colors">
        <ArrowLeft className="h-4 w-4" />
        Expense Claims
      </Link>

      <AlertDialog open={confirmDelete} onOpenChange={(open) => { if (!deleting) setConfirmDelete(open); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this expense claim?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes{" "}
              <span className="font-medium text-slate-800">{claim.claim_number}</span> — {claim.title},
              along with its lines and attached receipts. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async (e) => {
                e.preventDefault();
                setDeleting(true);
                const res = await fetch(`/api/claims/${claimId}`, { method: "DELETE" });
                if (!res.ok) {
                  const body = await res.json().catch(() => null);
                  toast.error(body?.error ?? "Failed to delete claim");
                  setDeleting(false);
                  return;
                }
                toast.success("Expense claim deleted");
                router.push("/dashboard/expense-claims");
                router.refresh();
              }}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
            >
              {deleting ? (<><Loader2 className="h-4 w-4 animate-spin mr-1.5" /> Deleting…</>) : "Delete claim"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Header */}
      <div className="crm-shell rounded-2xl p-5">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <Receipt className="h-5 w-5 text-indigo-600" />
              <code className="text-sm bg-slate-100 px-2 py-1 rounded font-mono">{claim.claim_number}</code>
              <Badge className={`text-xs ${STATUS_COLOR[claim.status]}`}>{claim.status.replace("_", " ")}</Badge>
              {claim.expense_category && (
                <Badge className={`text-xs ${colorForCategory(claim.expense_category)}`}>
                  {claim.expense_category.replace(/_/g, " ")}
                </Badge>
              )}
              {isPaidViaPayroll && (
                <Badge className="text-xs bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                  <Wallet className="h-3 w-3" />
                  Paid via payroll
                </Badge>
              )}
              {!isPaidViaPayroll && isPayrollMode && claim.status === "draft" && (
                <Badge className="text-xs bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center gap-1">
                  <Wallet className="h-3 w-3" />
                  Queued for next payroll
                </Badge>
              )}
              {isLocked && (
                <Badge className="text-xs bg-slate-100 text-slate-600 border border-slate-200 flex items-center gap-1">
                  <Lock className="h-3 w-3" />
                  Locked
                </Badge>
              )}
            </div>
            <h1 className="crm-title text-xl font-semibold text-slate-900 mt-2">{claim.title}</h1>
            {claim.description && <p className="text-sm text-slate-500 mt-1">{claim.description}</p>}
          </div>
          <div className="text-right flex-shrink-0 flex flex-col items-end gap-2">
            <div>
              <div className="text-2xl font-bold text-indigo-600">{claim.currency} {Number(claim.amount_claimed).toFixed(2)}</div>
              {claim.amount_approved != null && Number(claim.amount_approved) > 0 && (
                <div className="text-sm text-green-600">Approved: {claim.currency} {Number(claim.amount_approved).toFixed(2)}</div>
              )}
            </div>
            {!isLocked && (
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={openEdit}
                  className="text-xs"
                >
                  <Pencil className="h-3 w-3 mr-1.5" />
                  Edit
                </Button>
                {/* The API only permits deleting a draft claim — once it is
                    settled or cancelled the money has been accounted for. */}
                {claim.status === "draft" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setConfirmDelete(true)}
                    className="text-xs text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="h-3 w-3 mr-1.5" />
                    Delete
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Receipt thumbnail */}
        {claim.receipt_image_url && (
          <div className="mt-4">
            <button
              onClick={() => setImagePreview(true)}
              className="group flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 hover:border-indigo-300 transition-colors"
            >
              <div className="h-12 w-12 rounded-lg bg-white border border-slate-200 flex items-center justify-center overflow-hidden flex-shrink-0">
                <img
                  src={claim.receipt_image_url}
                  alt="Receipt"
                  className="h-full w-full object-cover"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; (e.target as HTMLImageElement).parentElement!.innerHTML = '<svg class="h-5 w-5 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>'; }}
                />
              </div>
              <div className="text-left">
                <div className="text-sm font-medium text-slate-700 group-hover:text-indigo-600 flex items-center gap-1">
                  View Receipt <ExternalLink className="h-3 w-3" />
                </div>
                <div className="text-xs text-slate-400 truncate max-w-xs">{claim.receipt_image_url}</div>
              </div>
            </button>
          </div>
        )}

        {/* Progress bar */}
        {!["rejected", "cancelled"].includes(claim.status) && (
          <div className="mt-4">
            <div className="flex items-center gap-0">
              {STATUS_STEPS.map((step, idx) => (
                <div key={step} className="flex items-center flex-1">
                  <div className={`h-2 flex-1 ${idx <= currentStepIdx ? "bg-indigo-500" : "bg-slate-200"} ${idx === 0 ? "rounded-l-full" : ""} ${idx === STATUS_STEPS.length - 1 ? "rounded-r-full" : ""}`} />
                  <div className={`h-3 w-3 rounded-full border-2 ${idx <= currentStepIdx ? "bg-indigo-500 border-indigo-500" : "bg-white border-slate-300"} flex-shrink-0 z-10 -mx-1.5`} />
                </div>
              ))}
            </div>
            <div className="flex justify-between mt-1">
              {STATUS_STEPS.map((step) => (
                <span key={step} className="text-xs text-slate-400 capitalize">{step.replace("_", " ")}</span>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
        {/* Main content */}
        <div className="col-span-2 space-y-4">
          {/* Expense Details */}
          <Card className="rounded-2xl border-slate-200/80">
            <CardHeader className="pb-2 px-5">
              <CardTitle className="text-sm text-slate-700">Expense Details</CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 flex items-center gap-1"><ShoppingBag className="h-3 w-3" />Merchant</label>
                  <div className="text-sm font-medium text-slate-800">{claim.merchant_name || claim.claimant_name || "—"}</div>
                </div>
                <div>
                  <label className="text-xs text-slate-400 flex items-center gap-1"><CalendarDays className="h-3 w-3" />Expense Date</label>
                  <div className="text-sm text-slate-800">
                    {claim.expense_date ? new Date(claim.expense_date).toLocaleDateString() : new Date(claim.created_at).toLocaleDateString()}
                  </div>
                </div>
                <div>
                  <label className="text-xs text-slate-400 flex items-center gap-1"><Tag className="h-3 w-3" />Category</label>
                  <div className="text-sm text-slate-800 capitalize">{(claim.expense_category || "other").replace(/_/g, " ")}</div>
                </div>
                <div>
                  <label className="text-xs text-slate-400 flex items-center gap-1"><MapPin className="h-3 w-3" />Employee</label>
                  <div className="text-sm font-medium text-slate-800">{claim.claimant_name || "—"}</div>
                  {claim.claimant_email && <div className="text-xs text-slate-500">{claim.claimant_email}</div>}
                </div>
              </div>
              {claim.description && (
                <div>
                  <label className="text-xs text-slate-400">Description</label>
                  <p className="text-sm text-slate-700 mt-0.5">{claim.description}</p>
                </div>
              )}
              {claim.internal_notes && (
                <div>
                  <label className="text-xs text-slate-400">Internal Notes</label>
                  <p className="text-sm text-slate-700 mt-0.5">{claim.internal_notes}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Claim Lines */}
          {claim.claim_lines.length > 0 && (
            <Card className="rounded-2xl border-slate-200/80">
              <CardHeader className="pb-2 px-5">
                <CardTitle className="text-sm text-slate-700">Claim Lines</CardTitle>
              </CardHeader>
              <CardContent className="px-5 pb-5">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-400 border-b border-slate-100">
                      <th className="pb-2">Description</th>
                      <th className="pb-2 text-right">Qty</th>
                      <th className="pb-2 text-right">Unit Price</th>
                      <th className="pb-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {claim.claim_lines.map((line) => (
                      <tr key={line.id} className="border-b border-slate-50 last:border-0">
                        <td className="py-2">{line.description}</td>
                        <td className="py-2 text-right">{line.qty}</td>
                        <td className="py-2 text-right">{claim.currency} {Number(line.unit_price).toFixed(2)}</td>
                        <td className="py-2 text-right font-medium">{claim.currency} {Number(line.amount).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}

          {/* Settlements */}
          {claim.claim_settlements.length > 0 && (
            <Card className="rounded-2xl border-slate-200/80">
              <CardHeader className="pb-2 px-5">
                <CardTitle className="text-sm text-slate-700 flex items-center gap-2">
                  <DollarSign className="h-4 w-4 text-green-600" />
                  Settlements
                </CardTitle>
              </CardHeader>
              <CardContent className="px-5 pb-5 space-y-2">
                {claim.claim_settlements.map((s) => (
                  <div key={s.id} className="flex items-center justify-between p-3 rounded-xl bg-green-50 border border-green-100">
                    <div>
                      <div className="text-sm font-medium capitalize">{s.settlement_type.replace("_", " ")}</div>
                      {s.payment_method && <div className="text-xs text-slate-500 capitalize">{s.payment_method.replace("_", " ")}</div>}
                      {s.reference && <div className="text-xs text-slate-400">Ref: {s.reference}</div>}
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-green-700">{s.currency} {Number(s.amount).toFixed(2)}</div>
                      <div className="text-xs text-slate-400">{new Date(s.settled_at).toLocaleDateString()}</div>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          {/* Actions */}
          {(actions.length > 0 || !["settled", "rejected", "cancelled"].includes(claim.status)) && (
            <Card className="rounded-2xl border-slate-200/80">
              <CardHeader className="pb-2 px-5">
                <CardTitle className="text-sm text-slate-700">Actions</CardTitle>
              </CardHeader>
              <CardContent className="px-5 pb-5 space-y-3">
                <Input
                  value={actionNotes}
                  onChange={(e) => setActionNotes(e.target.value)}
                  placeholder="Notes (optional)"
                  className="text-sm"
                />
                {actions
                  // Hide the explicit "Settle" button for payroll-mode
                  // claims — payroll run is the only legitimate way they
                  // get marked settled, otherwise we'd risk a manual
                  // settle then a payroll run double-counting the amount.
                  .filter(
                    (a) => !(isPayrollMode && a.to === "settled")
                  )
                  .map((action) => (
                    <Button
                      key={action.to}
                      onClick={() => transition(action.to)}
                      disabled={transitioning}
                      className={`w-full text-white ${action.color}`}
                      size="sm"
                    >
                      {transitioning ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <Send className="h-3 w-3 mr-1" />}
                      {action.label}
                    </Button>
                  ))}
                {!isPayrollMode &&
                  !["settled", "rejected", "cancelled"].includes(claim.status) && (
                  <Button
                    onClick={() => setSettleModal(true)}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                    size="sm"
                  >
                    <DollarSign className="h-3 w-3 mr-1" />
                    Reimburse Now
                  </Button>
                )}
                {isPayrollMode && !isPaidViaPayroll && claim.status === "draft" && (
                  <div className="rounded-lg bg-indigo-50 border border-indigo-100 p-3 text-xs text-indigo-800">
                    <div className="font-medium flex items-center gap-1.5">
                      <Wallet className="h-3.5 w-3.5" />
                      Bundled into next payroll
                    </div>
                    <p className="mt-1 text-indigo-700/80">
                      This claim will be folded into the employee&apos;s next
                      payslip allowances when you generate a payroll run for the
                      relevant period — no separate payment needed.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Timeline */}
          <Card className="rounded-2xl border-slate-200/80">
            <CardHeader className="pb-2 px-5">
              <CardTitle className="text-sm text-slate-700">Timeline</CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-5">
              <div className="space-y-3">
                {claim.claim_events.slice().reverse().map((event) => (
                  <div key={event.id} className="flex gap-3">
                    <div className="mt-0.5 h-6 w-6 rounded-full bg-slate-100 flex items-center justify-center flex-shrink-0">
                      {event.event_type === "created" && <FileText className="h-3 w-3 text-slate-500" />}
                      {event.event_type === "status_change" && event.to_status === "approved" && <CheckCircle className="h-3 w-3 text-green-500" />}
                      {event.event_type === "status_change" && event.to_status === "rejected" && <XCircle className="h-3 w-3 text-red-500" />}
                      {event.event_type === "settled" && <DollarSign className="h-3 w-3 text-emerald-500" />}
                      {event.event_type === "status_change" && !["approved", "rejected"].includes(event.to_status || "") && <Clock className="h-3 w-3 text-blue-500" />}
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-700">
                        {event.event_type === "created" && "Expense Claim Created"}
                        {event.event_type === "status_change" && `→ ${(event.to_status || "").replace("_", " ")}`}
                        {event.event_type === "settled" && "Reimbursement Settled"}
                      </div>
                      {event.notes && <div className="text-xs text-slate-500">{event.notes}</div>}
                      <div className="text-xs text-slate-400">{new Date(event.created_at).toLocaleString()}</div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Settle modal */}
      {settleModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <DollarSign className="h-5 w-5 text-emerald-600" />
                Reimburse Expense
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium">Settlement Type</label>
                <select
                  value={settleForm.settlement_type}
                  onChange={(e) => setSettleForm((f) => ({ ...f, settlement_type: e.target.value }))}
                  className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="reimbursement">Reimbursement</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="credit_note">Credit Note</option>
                  <option value="write_off">Write Off</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium">Amount</label>
                  <Input
                    type="number"
                    value={settleForm.amount}
                    onChange={(e) => setSettleForm((f) => ({ ...f, amount: e.target.value }))}
                    placeholder={String(claim.amount_approved || claim.amount_claimed)}
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Payment Method</label>
                  <select
                    value={settleForm.payment_method}
                    onChange={(e) => setSettleForm((f) => ({ ...f, payment_method: e.target.value }))}
                    className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2"
                  >
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="cash">Cash</option>
                    <option value="ewallet">E-Wallet</option>
                    <option value="credit_card">Credit Card</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-sm font-medium">Bank / Transaction Reference</label>
                <Input
                  value={settleForm.reference}
                  onChange={(e) => setSettleForm((f) => ({ ...f, reference: e.target.value }))}
                  placeholder="e.g. TRX-20260307-001"
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-sm font-medium">Notes</label>
                <Input
                  value={settleForm.notes}
                  onChange={(e) => setSettleForm((f) => ({ ...f, notes: e.target.value }))}
                  className="mt-1"
                />
              </div>
              <div className="flex gap-3">
                <Button variant="outline" onClick={() => setSettleModal(false)} className="flex-1">Cancel</Button>
                <Button onClick={settle} disabled={settling} className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white">
                  {settling ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm Reimbursement"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Edit modal */}
      {editModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <Card className="w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Pencil className="h-5 w-5 text-indigo-600" />
                Edit Expense Claim
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium">Title *</label>
                <Input
                  value={editForm.title}
                  onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
                  className="mt-1"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium">Amount *</label>
                  <Input
                    type="number"
                    value={editForm.amount_claimed}
                    onChange={(e) => setEditForm((f) => ({ ...f, amount_claimed: e.target.value }))}
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Expense Date</label>
                  <Input
                    type="date"
                    value={editForm.expense_date}
                    onChange={(e) => setEditForm((f) => ({ ...f, expense_date: e.target.value }))}
                    className="mt-1"
                  />
                </div>
              </div>
              <div>
                <label className="text-sm font-medium">Category</label>
                <Input
                  value={editForm.expense_category}
                  onChange={(e) => setEditForm((f) => ({ ...f, expense_category: e.target.value }))}
                  className="mt-1"
                  placeholder="e.g. meals, transport"
                />
              </div>
              <div>
                <label className="text-sm font-medium">Merchant Name</label>
                <Input
                  value={editForm.merchant_name}
                  onChange={(e) => setEditForm((f) => ({ ...f, merchant_name: e.target.value }))}
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-sm font-medium">Description</label>
                <textarea
                  value={editForm.description}
                  onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
                  rows={3}
                  className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2 resize-none"
                />
              </div>

              <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-3 space-y-3">
                <div className="text-xs font-medium text-indigo-700 uppercase tracking-wider">
                  Reimbursement
                </div>
                <div>
                  <label className="text-sm font-medium">
                    Pay to Employee
                    {editForm.reimbursement_method === "payroll" && (
                      <span className="text-rose-500 ml-1">*</span>
                    )}
                  </label>
                  <select
                    value={editForm.employee_id}
                    onChange={(e) => setEditForm((f) => ({ ...f, employee_id: e.target.value }))}
                    className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2"
                  >
                    <option value="">— Select employee —</option>
                    {employeesList.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.employee_id})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium">How to pay</label>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    {(["payroll", "direct"] as const).map((m) => (
                      <label
                        key={m}
                        className={`cursor-pointer rounded-lg border px-3 py-2 text-xs ${
                          editForm.reimbursement_method === m
                            ? "border-indigo-500 bg-white shadow-sm"
                            : "border-slate-200 bg-white/60"
                        }`}
                      >
                        <input
                          type="radio"
                          name="edit_reimbursement_method"
                          value={m}
                          checked={editForm.reimbursement_method === m}
                          onChange={() => setEditForm((f) => ({ ...f, reimbursement_method: m }))}
                          className="sr-only"
                        />
                        <div className="font-medium text-slate-800">
                          {m === "payroll" ? "Bundle into payroll" : "Pay out now"}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {m === "payroll"
                            ? "Adds to next payslip allowances."
                            : "Reimburse immediately on settle."}
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex gap-3">
                <Button variant="outline" onClick={() => setEditModal(false)} className="flex-1">
                  Cancel
                </Button>
                <Button
                  onClick={saveEdit}
                  disabled={editing}
                  className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  {editing ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Changes"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Receipt image preview */}
      {imagePreview && claim.receipt_image_url && (
        <div
          className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
          onClick={() => setImagePreview(false)}
        >
          <div className="relative max-w-2xl w-full" onClick={(e) => e.stopPropagation()}>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setImagePreview(false)}
              className="absolute -top-10 right-0 text-white hover:text-white/80"
            >
              ✕ Close
            </Button>
            <img
              src={claim.receipt_image_url}
              alt="Receipt"
              className="w-full rounded-2xl shadow-2xl"
            />
            <a
              href={claim.receipt_image_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 flex items-center justify-center gap-2 text-sm text-white/70 hover:text-white transition-colors"
            >
              <ExternalLink className="h-3 w-3" />
              Open in new tab
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
