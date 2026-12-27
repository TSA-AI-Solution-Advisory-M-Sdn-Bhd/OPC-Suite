"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useCurrency } from "@/hooks/useCurrency";
import { createClient } from "@/lib/supabase/client";
import { compressImageForUpload } from "@/lib/utils/image-compress";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import Link from "next/link";
import {
  Receipt, Plus, Search, Camera, Filter, ChevronRight,
  Loader2, ScanLine, CheckCircle2, Upload, X, Briefcase,
} from "lucide-react";

interface Claim {
  id: string;
  claim_number: string;
  claim_type: string;
  status: string;
  title: string;
  claimant_name?: string;
  amount_claimed: number;
  amount_approved?: number;
  currency: string;
  expense_category?: string;
  created_at: string;
  project_id?: string | null;
  projects?: { id: string; name?: string | null; title?: string | null } | null;
}

// Fallback categories used until we load the user's saved settings. The user
// can manage their full list in Settings → Expense Claims.
const DEFAULT_EXPENSE_CATEGORIES = [
  "meals", "transport", "accommodation", "office_supplies",
  "entertainment", "training", "medical", "mileage",
  "communication", "other",
];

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

// Stable tint applied to custom categories so each one renders the same colour
// across the table even though we don't know the names ahead of time.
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
  // Hash the category name into a deterministic palette slot.
  let hash = 0;
  for (let i = 0; i < cat.length; i++) {
    hash = (hash * 31 + cat.charCodeAt(i)) >>> 0;
  }
  return CUSTOM_CATEGORY_PALETTE[hash % CUSTOM_CATEGORY_PALETTE.length];
}

// Solo / OPC workflow: only `draft`, `settled`, `cancelled` are reachable.
// Legacy statuses are still rendered correctly when they appear in old data.
const STATUS_COLOR: Record<string, string> = {
  draft:        "bg-slate-100 text-slate-600",
  settled:      "bg-emerald-100 text-emerald-700",
  cancelled:    "bg-slate-100 text-slate-400",
  // Legacy values from earlier multi-stage workflow:
  submitted:    "bg-blue-100 text-blue-700",
  under_review: "bg-amber-100 text-amber-700",
  approved:     "bg-green-100 text-green-700",
  rejected:     "bg-red-100 text-red-600",
};

export function ExpenseClaimsDashboardView() {
  const currency = useCurrency();
  const [claims, setClaims] = useState<Claim[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [showNew, setShowNew] = useState(false);
  const [ocrMode, setOcrMode] = useState(false);
  const [categories, setCategories] = useState<string[]>(DEFAULT_EXPENSE_CATEGORIES);
  // Mirror the per-user expense_claims_settings:
  //   - ocrEnabled gates the "Scan Receipt" button below
  //   - reimbursementSlaDays drives the overdue badge on each row
  const [ocrEnabled, setOcrEnabled] = useState(true);
  const [reimbursementSlaDays, setReimbursementSlaDays] = useState<number | null>(5);

  // Pull the user's saved category list from settings on mount. We fall back
  // to the built-in defaults if the user hasn't customised them.
  useEffect(() => {
    async function loadCategories() {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("user_profiles")
        .select("automation_settings")
        .eq("id", user.id)
        .single();
      const stored = ((data?.automation_settings ?? {}) as Record<string, unknown>)
        .expense_claims_settings as
        | {
            default_expense_categories?: string[];
            enable_ocr?: boolean;
            reimbursement_sla_days?: string | number;
          }
        | undefined;
      if (stored?.default_expense_categories && stored.default_expense_categories.length > 0) {
        setCategories(stored.default_expense_categories);
      }
      if (stored?.enable_ocr === false) setOcrEnabled(false);
      if (stored?.reimbursement_sla_days !== undefined) {
        const parsed = Number(stored.reimbursement_sla_days);
        setReimbursementSlaDays(Number.isFinite(parsed) && parsed > 0 ? parsed : null);
      }
    }
    loadCategories();
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ claim_type: "employee" });
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (categoryFilter !== "all") params.set("expense_category", categoryFilter);
    const res = await fetch(`/api/claims?${params}`);
    if (res.ok) {
      const json = await res.json();
      setClaims(json.data || []);
      setTotal(json.count || 0);
    }
    setLoading(false);
  }, [statusFilter, categoryFilter]);

  useEffect(() => { load(); }, [load]);

  const filtered = claims.filter((c) =>
    !search ||
    c.claim_number.toLowerCase().includes(search.toLowerCase()) ||
    c.title.toLowerCase().includes(search.toLowerCase()) ||
    (c.claimant_name || "").toLowerCase().includes(search.toLowerCase())
  );

  const byStatus = claims.reduce((acc, c) => {
    acc[c.status] = (acc[c.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const totalClaimed = claims.reduce((s, c) => s + Number(c.amount_claimed), 0);
  const totalApproved = claims.reduce((s, c) => s + Number(c.amount_approved || 0), 0);

  function openNewClaim(withOcr: boolean) {
    setOcrMode(withOcr);
    setShowNew(true);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="crm-title text-2xl font-semibold text-slate-900 flex items-center gap-2">
            <Receipt className="h-6 w-6 text-indigo-600" />
            Expense Claims
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">Employee expense reimbursement</p>
        </div>
        <div className="flex items-center gap-2">
          {ocrEnabled && (
            <Button
              variant="outline"
              onClick={() => openNewClaim(true)}
              className="border-indigo-200 text-indigo-600 hover:bg-indigo-50"
            >
              <Camera className="h-4 w-4 mr-2" />
              Scan Receipt
            </Button>
          )}
          <Button onClick={() => openNewClaim(false)} className="bg-indigo-600 hover:bg-indigo-700 text-white">
            <Plus className="h-4 w-4 mr-2" />
            New Claim
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: "Total Claims", value: total, color: "text-slate-900" },
          { label: "Open (Draft)", value: byStatus.draft || 0, color: "text-amber-600" },
          { label: "Total Claimed", value: `${currency} ${totalClaimed.toFixed(2)}`, color: "text-blue-600" },
          { label: "Total Settled", value: `${currency} ${totalApproved.toFixed(2)}`, color: "text-emerald-600" },
        ].map((stat) => (
          <div key={stat.label} className="crm-shell rounded-xl p-4">
            <div className={`text-xl font-bold ${stat.color}`}>{stat.value}</div>
            <div className="text-xs text-slate-500 mt-0.5">{stat.label}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search expense claims…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white"
        >
          <option value="all">All Categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>{cat.replace(/_/g, " ")}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white"
        >
          <option value="all">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="settled">Settled</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <Button variant="outline" size="sm" onClick={load}>
          <Filter className="h-4 w-4 mr-1" /> Refresh
        </Button>
      </div>

      {/* Claims table */}
      {loading ? (
        <div className="flex items-center gap-2 text-slate-500 text-sm p-6">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading expense claims…
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-slate-400">
          <Receipt className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p>No expense claims found</p>
          <Button size="sm" className="mt-3 bg-indigo-600 hover:bg-indigo-700 text-white" onClick={() => openNewClaim(false)}>
            <Plus className="h-4 w-4 mr-1" /> Submit first expense
          </Button>
        </div>
      ) : (
        <div className="crm-shell rounded-2xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50">
                <th className="text-left p-3 font-medium text-slate-600">Claim #</th>
                <th className="text-left p-3 font-medium text-slate-600">Category</th>
                <th className="text-left p-3 font-medium text-slate-600">Title</th>
                <th className="text-left p-3 font-medium text-slate-600">Employee</th>
                <th className="text-left p-3 font-medium text-slate-600">Amount</th>
                <th className="text-left p-3 font-medium text-slate-600">Project</th>
                <th className="text-left p-3 font-medium text-slate-600">Status</th>
                <th className="text-left p-3 font-medium text-slate-600">Date</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((claim) => (
                <tr key={claim.id} className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors">
                  <td className="p-3">
                    <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded font-mono">{claim.claim_number}</code>
                  </td>
                  <td className="p-3">
                    {claim.expense_category ? (
                      <Badge className={`text-xs ${colorForCategory(claim.expense_category)}`}>
                        {claim.expense_category.replace(/_/g, " ")}
                      </Badge>
                    ) : (
                      <span className="text-slate-400 text-xs">—</span>
                    )}
                  </td>
                  <td className="p-3 max-w-xs">
                    <span className="truncate block font-medium text-slate-800">{claim.title}</span>
                  </td>
                  <td className="p-3 text-slate-600">{claim.claimant_name || "—"}</td>
                  <td className="p-3">
                    <div className="font-medium">{claim.currency} {Number(claim.amount_claimed).toFixed(2)}</div>
                    {claim.amount_approved != null && Number(claim.amount_approved) > 0 && (
                      <div className="text-xs text-green-600">Approved: {claim.currency} {Number(claim.amount_approved).toFixed(2)}</div>
                    )}
                  </td>
                  <td className="p-3">
                    {(claim.projects?.title || claim.projects?.name) ? (
                      <span className="inline-flex items-center gap-1 text-xs text-slate-600">
                        <Briefcase className="h-3 w-3" />
                        {claim.projects.title || claim.projects.name}
                      </span>
                    ) : (
                      <span className="text-slate-400 text-xs">—</span>
                    )}
                  </td>
                  <td className="p-3">
                    <div className="flex flex-col gap-1 items-start">
                      <Badge className={`text-xs ${STATUS_COLOR[claim.status] || ""}`}>
                        {claim.status.replace("_", " ")}
                      </Badge>
                      {(() => {
                        // Reimbursement SLA badge: turn on once a claim is
                        // older than `reimbursement_sla_days` and not yet
                        // settled. Helps founders spot self-payback debt.
                        if (!reimbursementSlaDays) return null;
                        if (claim.status === "settled" || claim.status === "rejected") return null;
                        const ageDays = Math.floor(
                          (Date.now() - new Date(claim.created_at).getTime()) / 86_400_000,
                        );
                        if (ageDays < reimbursementSlaDays) return null;
                        return (
                          <span className="text-[10px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-full">
                            Overdue {ageDays - reimbursementSlaDays}d
                          </span>
                        );
                      })()}
                    </div>
                  </td>
                  <td className="p-3 text-slate-500 text-xs">
                    {new Date(claim.created_at).toLocaleDateString()}
                  </td>
                  <td className="p-3">
                    <Link href={`/dashboard/expense-claims/${claim.id}`}>
                      <Button size="sm" variant="ghost" className="text-indigo-600 hover:text-indigo-700">
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showNew && (
        <NewExpenseClaimModal
          initialOcr={ocrMode && ocrEnabled}
          ocrEnabled={ocrEnabled}
          categories={categories}
          onClose={() => setShowNew(false)}
          onCreated={load}
        />
      )}
    </div>
  );
}


function NewExpenseClaimModal({
  initialOcr,
  ocrEnabled,
  categories,
  onClose,
  onCreated,
}: {
  initialOcr: boolean;
  ocrEnabled: boolean;
  categories: string[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"ocr" | "manual">(initialOcr ? "ocr" : "manual");
  const [preview, setPreview] = useState<string | null>(null);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [scanning, setScanning] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [optimizing, setOptimizing] = useState(false);
  const [ocrDone, setOcrDone] = useState(false);
  const [saving, setSaving] = useState(false);

  // Default the selected category to "other" when available, otherwise pick the
  // first user-defined category so the dropdown never shows an empty value.
  const initialCategory = categories.includes("other")
    ? "other"
    : categories[0] || "other";

  const [form, setForm] = useState({
    title: "",
    amount_claimed: "",
    expense_date: "",
    expense_category: initialCategory,
    description: "",
    receipt_image_url: "",
    merchant_name: "",
    project_id: "",
    service_job_id: "",
    employee_id: "",
    // Default mirrors the DB default in migration 064 — most users
    // want their reimbursements rolled into next month's payroll.
    reimbursement_method: "payroll" as "payroll" | "direct",
  });

  const [projectsList, setProjectsList] = useState<{ id: string; title: string }[]>([]);
  const [serviceJobsList, setServiceJobsList] = useState<{ id: string; title: string }[]>([]);
  const [employeesList, setEmployeesList] = useState<
    { id: string; name: string; employee_id: string }[]
  >([]);

  useEffect(() => {
    async function fetchLinked() {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: projects } = await supabase
        .from("projects")
        .select("id, title")
        .eq("user_id", user.id)
        .order("title");
      if (projects) setProjectsList(projects);

      // Pull only active employees so the dropdown stays clean. Inactive
      // staff still on the books would just confuse a user who's
      // bundling reimbursements into next month's payroll — they
      // wouldn't get a payslip anyway.
      const { data: employees } = await supabase
        .from("employees")
        .select("id, name, employee_id")
        .eq("user_id", user.id)
        .eq("status", "active")
        .order("name");
      if (employees) setEmployeesList(employees);

      const sjRes = await fetch("/api/service-jobs?status=draft,in_progress,scheduled");
      if (sjRes.ok) {
        const sjData = await sjRes.json();
        setServiceJobsList(sjData.jobs ?? []);
      }
    }
    fetchLinked();
  }, []);

  function update(field: string, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("File size must be under 10 MB");
      return;
    }
    await ingestReceiptFile(file);
  }

  /**
   * Shared pipeline for the OCR mode and the manual-mode file input:
   *   1. show an immediate preview from the original (snappy UX)
   *   2. down-scale + re-encode to JPEG in the background so the upload
   *      and OCR payloads stay under the Vercel 4.5 MB body limit
   *   3. swap state to the compressed file once ready
   *
   * The Scan / Submit buttons are gated on `optimizing` so the user can't
   * race past compression and ship a 7 MB iPhone photo by accident.
   */
  async function ingestReceiptFile(file: File) {
    setReceiptFile(file);
    const reader = new FileReader();
    reader.onload = () => setPreview(reader.result as string);
    reader.readAsDataURL(file);

    setOptimizing(true);
    try {
      const compressed = await compressImageForUpload(file);
      if (compressed !== file) {
        setReceiptFile(compressed);
        const next = new FileReader();
        next.onload = () => setPreview(next.result as string);
        next.readAsDataURL(compressed);
      }
    } finally {
      setOptimizing(false);
    }
  }

  function clearFile() {
    setReceiptFile(null);
    setPreview(null);
    setOcrDone(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function uploadToStorage(file: File): Promise<string | null> {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { toast.error("Not authenticated"); return null; }
    const ext = file.name.split(".").pop() || "jpg";
    // Mirror the documents-side layout (Expenses Receipt → Feb '26)
    // by partitioning the storage path on the same expense-date
    // month. Falls back to today when the user hasn't filled the
    // date yet at upload time. The api/claims POST uses the same
    // expense_date so the doc-row and storage path stay consistent.
    const sourceDate = form.expense_date ? new Date(form.expense_date) : new Date();
    const ym = `${sourceDate.getFullYear()}-${String(sourceDate.getMonth() + 1).padStart(2, "0")}`;
    const path = `${user.id}/receipts/${ym}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
    const { error } = await supabase.storage.from("user-documents").upload(path, file, { contentType: file.type });
    if (error) {
      toast.error("Failed to upload receipt");
      return null;
    }
    const { data: urlData } = await supabase.storage
      .from("user-documents")
      .createSignedUrl(path, 86400);
    return urlData?.signedUrl || path;
  }

  async function scanReceipt() {
    if (!receiptFile || !preview) {
      toast.error("Please upload a receipt image first");
      return;
    }
    setScanning(true);
    try {
      const base64 = preview.split(",")[1];
      const mimeType = receiptFile.type || "image/jpeg";

      const res = await fetch("/api/claims/ocr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: base64, mimeType }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({ error: "OCR failed" }));
        toast.error(e.error || "OCR scan failed");
        setScanning(false);
        return;
      }
      const data = await res.json();
      const result = data.result || data;
      const items = result.items as { description?: string; qty?: number; unit_price?: number }[] | undefined;
      const descParts: string[] = [];
      if (items?.length) {
        items.forEach((item) => {
          if (item.description) descParts.push(`${item.description}${item.unit_price != null ? ` (${item.unit_price})` : ""}`);
        });
      }

      setForm((prev) => ({
        ...prev,
        title: result.merchant_name || prev.title,
        amount_claimed: result.total_amount != null ? String(result.total_amount) : prev.amount_claimed,
        expense_date: result.date || prev.expense_date,
        expense_category: result.category || prev.expense_category || "other",
        description: descParts.length > 0 ? descParts.join(", ") : result.description || prev.description,
        merchant_name: result.merchant_name || prev.merchant_name,
      }));
      setOcrDone(true);
      toast.success("Receipt scanned — please verify the details");
    } catch {
      toast.error("Network error during OCR scan");
    } finally {
      setScanning(false);
    }
  }

  async function submit() {
    if (!form.title.trim()) { toast.error("Title is required"); return; }
    if (!form.amount_claimed || Number(form.amount_claimed) <= 0) { toast.error("Amount is required"); return; }
    setSaving(true);

    let receiptUrl = form.receipt_image_url;
    if (receiptFile && !receiptUrl) {
      setUploading(true);
      const url = await uploadToStorage(receiptFile);
      setUploading(false);
      if (url) receiptUrl = url;
    }

    // Payroll-mode claims are useless without an employee_id — payroll
    // run lookup keys on it. We still allow it to be empty for direct
    // mode (e.g. one-off contractor reimbursement that doesn't map to a
    // payslip) but show a hard error when the user asked for payroll
    // and didn't pick anyone.
    if (form.reimbursement_method === "payroll" && !form.employee_id) {
      toast.error(
        "Pick an employee — required for payroll-bundled reimbursements"
      );
      setSaving(false);
      return;
    }

    const res = await fetch("/api/claims", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        claim_type: "employee",
        claim_reason: "expense_reimbursement",
        title: form.title.trim(),
        amount_claimed: parseFloat(form.amount_claimed) || 0,
        description: form.description,
        receipt_image_url: receiptUrl || undefined,
        receipt_size_bytes: receiptFile?.size,
        receipt_mime_type: receiptFile?.type,
        merchant_name: form.merchant_name || undefined,
        expense_date: form.expense_date || undefined,
        expense_category: form.expense_category || undefined,
        project_id: form.project_id || undefined,
        service_job_id: form.service_job_id || undefined,
        employee_id: form.employee_id || undefined,
        reimbursement_method: form.reimbursement_method,
      }),
    });
    setSaving(false);
    if (res.ok) {
      const payload = (await res.json().catch(() => ({}))) as { document_warning?: string };
      toast.success("Expense claim created");
      // Non-fatal: the claim row was saved but the receipt couldn't be linked
      // into the Documents → Claims folder. Surface so the user can re-attach.
      if (payload.document_warning) {
        toast.warning(payload.document_warning);
      }
      onCreated();
      onClose();
    } else {
      const e = await res.json().catch(() => ({ error: "Failed" }));
      toast.error(e.error || "Failed to create expense claim");
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl">
        <div className="flex items-center justify-between p-5 border-b border-slate-100">
          <h2 className="font-semibold text-slate-900 flex items-center gap-2">
            <Receipt className="h-5 w-5 text-indigo-600" />
            New Expense Claim
          </h2>
          <Button size="sm" variant="ghost" onClick={onClose}>✕</Button>
        </div>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          {/* Mode toggle — Scan tab is hidden when OCR is disabled in settings */}
          <div className="flex rounded-xl border border-slate-200 overflow-hidden">
            {ocrEnabled && (
              <button
                onClick={() => setMode("ocr")}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium transition-colors ${
                  mode === "ocr"
                    ? "bg-indigo-50 text-indigo-700 border-r border-indigo-200"
                    : "text-slate-500 hover:bg-slate-50 border-r border-slate-200"
                }`}
              >
                <ScanLine className="h-4 w-4" />
                Scan Receipt
              </button>
            )}
            <button
              onClick={() => setMode("manual")}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium transition-colors ${
                mode === "manual"
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <Plus className="h-4 w-4" />
              Manual Entry
            </button>
          </div>

          {/* OCR upload section */}
          {mode === "ocr" && !ocrDone && (
            <div className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileSelect}
                className="hidden"
              />

              {!preview ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full flex flex-col items-center justify-center gap-3 py-8 px-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-indigo-400 hover:bg-indigo-50/30 transition-colors cursor-pointer"
                >
                  <div className="p-3 rounded-full bg-indigo-50">
                    <Camera className="h-6 w-6 text-indigo-600" />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-medium text-slate-700">Take photo or upload receipt</p>
                    <p className="text-xs text-slate-400 mt-0.5">JPG, PNG, HEIC — max 10 MB</p>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Upload className="h-3 w-3" />
                    Click to choose file
                  </div>
                </button>
              ) : (
                <div className="space-y-3">
                  <div className="relative">
                    <img
                      src={preview}
                      alt="Receipt preview"
                      className="w-full max-h-48 object-contain rounded-lg border border-slate-200"
                    />
                    <button
                      type="button"
                      onClick={clearFile}
                      className="absolute top-2 right-2 p-1.5 rounded-full bg-white/90 shadow hover:bg-red-50 transition-colors"
                    >
                      <X className="h-3.5 w-3.5 text-slate-600" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex-1"
                    >
                      <Upload className="h-3.5 w-3.5 mr-1.5" />
                      Change
                    </Button>
                    <Button
                      type="button"
                      onClick={scanReceipt}
                      disabled={scanning || optimizing}
                      size="sm"
                      className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white"
                    >
                      {optimizing ? (
                        <><Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> Optimizing…</>
                      ) : scanning ? (
                        <><Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> Scanning…</>
                      ) : (
                        <><ScanLine className="h-3.5 w-3.5 mr-1.5" /> Scan Receipt</>
                      )}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* OCR success banner */}
          {ocrDone && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 p-3 rounded-xl bg-green-50 border border-green-200 text-green-700 text-sm">
                <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
                OCR extracted — please verify the fields below
              </div>
              {preview && (
                <img
                  src={preview}
                  alt="Receipt"
                  className="w-full max-h-32 object-contain rounded-lg border border-slate-200"
                />
              )}
            </div>
          )}

          {/* Form fields */}
          {(mode === "manual" || ocrDone) && (
            <>
              {/* Allow manual receipt upload in manual mode too */}
              {mode === "manual" && (
                <div>
                  <label className="text-sm font-medium text-slate-700">Receipt Image (optional)</label>
                  <input
                    ref={mode === "manual" ? fileInputRef : undefined}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      await ingestReceiptFile(file);
                    }}
                    className="mt-1 w-full text-sm file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:text-indigo-700 file:text-xs file:font-medium hover:file:bg-indigo-100 cursor-pointer"
                  />
                  {optimizing && (
                    <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5">
                      <Loader2 className="h-3 w-3 animate-spin" /> Optimizing image…
                    </p>
                  )}
                  {preview && (
                    <img src={preview} alt="Receipt" className="mt-2 w-full max-h-32 object-contain rounded-lg border border-slate-200" />
                  )}
                </div>
              )}
              <div>
                <label className="text-sm font-medium">Title *</label>
                <Input
                  value={form.title}
                  onChange={(e) => update("title", e.target.value)}
                  placeholder="e.g. Client lunch, Taxi to airport"
                  className="mt-1"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium">Amount *</label>
                  <Input
                    type="number"
                    value={form.amount_claimed}
                    onChange={(e) => update("amount_claimed", e.target.value)}
                    placeholder="0.00"
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Expense Date</label>
                  <Input
                    type="date"
                    value={form.expense_date}
                    onChange={(e) => update("expense_date", e.target.value)}
                    className="mt-1"
                  />
                </div>
              </div>
              <div>
                <label className="text-sm font-medium">Category</label>
                <select
                  value={form.expense_category}
                  onChange={(e) => update("expense_category", e.target.value)}
                  className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-400 mt-1">
                  Manage categories in Settings → Expense Claims.
                </p>
              </div>
              <div>
                <label className="text-sm font-medium">Project (optional)</label>
                <select
                  value={form.project_id}
                  onChange={(e) => update("project_id", e.target.value)}
                  className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="">No project</option>
                  {projectsList.map((p) => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>
              </div>
              {serviceJobsList.length > 0 && (
              <div>
                <label className="text-sm font-medium">Service Job (optional)</label>
                <select
                  value={form.service_job_id}
                  onChange={(e) => update("service_job_id", e.target.value)}
                  className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="">No service job</option>
                  {serviceJobsList.map((sj) => (
                    <option key={sj.id} value={sj.id}>{sj.title}</option>
                  ))}
                </select>
              </div>
              )}
              <div>
                <label className="text-sm font-medium">Merchant Name</label>
                <Input
                  value={form.merchant_name}
                  onChange={(e) => update("merchant_name", e.target.value)}
                  placeholder="Vendor name"
                  className="mt-1"
                />
              </div>

              {/* Reimbursement routing — who gets paid back, and how. */}
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-3 space-y-3">
                <div className="text-xs font-medium text-indigo-700 uppercase tracking-wider">
                  Reimbursement
                </div>

                <div>
                  <label className="text-sm font-medium">
                    Pay to Employee
                    {form.reimbursement_method === "payroll" && (
                      <span className="text-rose-500 ml-1">*</span>
                    )}
                  </label>
                  <select
                    value={form.employee_id}
                    onChange={(e) => update("employee_id", e.target.value)}
                    className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2"
                  >
                    <option value="">— Select employee —</option>
                    {employeesList.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.employee_id})
                      </option>
                    ))}
                  </select>
                  {employeesList.length === 0 && (
                    <p className="text-xs text-amber-600 mt-1">
                      No active employees yet —{" "}
                      <Link
                        href="/dashboard/hrm"
                        className="underline hover:text-amber-700"
                      >
                        add one in HRM
                      </Link>{" "}
                      to use payroll-bundled reimbursements.
                    </p>
                  )}
                </div>

                <div>
                  <label className="text-sm font-medium">How to pay</label>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <label
                      className={`cursor-pointer rounded-lg border px-3 py-2 text-xs ${
                        form.reimbursement_method === "payroll"
                          ? "border-indigo-500 bg-white shadow-sm"
                          : "border-slate-200 bg-white/60"
                      }`}
                    >
                      <input
                        type="radio"
                        name="reimbursement_method"
                        value="payroll"
                        checked={form.reimbursement_method === "payroll"}
                        onChange={() => update("reimbursement_method", "payroll")}
                        className="sr-only"
                      />
                      <div className="font-medium text-slate-800">
                        Bundle into payroll
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Adds to next month&apos;s payslip allowances. One cash
                        outflow per pay run.
                      </div>
                    </label>
                    <label
                      className={`cursor-pointer rounded-lg border px-3 py-2 text-xs ${
                        form.reimbursement_method === "direct"
                          ? "border-indigo-500 bg-white shadow-sm"
                          : "border-slate-200 bg-white/60"
                      }`}
                    >
                      <input
                        type="radio"
                        name="reimbursement_method"
                        value="direct"
                        checked={form.reimbursement_method === "direct"}
                        onChange={() => update("reimbursement_method", "direct")}
                        className="sr-only"
                      />
                      <div className="font-medium text-slate-800">
                        Pay out now
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Reimburse immediately — settle records the cash outflow.
                      </div>
                    </label>
                  </div>
                </div>
              </div>

              <div>
                <label className="text-sm font-medium">Description</label>
                <textarea
                  value={form.description}
                  onChange={(e) => update("description", e.target.value)}
                  rows={3}
                  className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2 resize-none"
                  placeholder="Details about this expense…"
                />
              </div>
            </>
          )}
        </div>

        <div className="flex gap-3 p-5 border-t border-slate-100">
          <Button variant="outline" onClick={onClose} className="flex-1">Cancel</Button>
          <Button
            onClick={submit}
            disabled={saving || uploading || optimizing || (mode === "ocr" && !ocrDone)}
            className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            {saving || uploading || optimizing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                {optimizing ? "Optimizing…" : uploading ? "Uploading…" : "Saving…"}
              </>
            ) : (
              "Create Expense Claim"
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
