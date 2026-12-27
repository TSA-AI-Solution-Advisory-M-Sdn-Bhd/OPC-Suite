"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useCurrency } from "@/hooks/useCurrency";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import Link from "next/link";
import {
  RotateCcw, Plus, Search, User, Building2,
  Filter, ChevronRight, Loader2, Camera, X, ImageIcon,
} from "lucide-react";

interface ReturnClaim {
  id: string;
  claim_number: string;
  claim_type: "customer" | "supplier";
  status: string;
  title: string;
  claimant_name?: string;
  amount_claimed: number;
  amount_approved?: number;
  currency: string;
  created_at: string;
  submitted_at?: string;
}

const RETURN_TYPE_ICON = {
  customer: User,
  supplier: Building2,
};

const RETURN_TYPE_COLOR = {
  customer: "bg-blue-50 text-blue-700 border-blue-200",
  supplier: "bg-purple-50 text-purple-700 border-purple-200",
};

// Solo / OPC workflow: only `draft`, `settled`, `cancelled` are reachable.
// Legacy statuses retain their colors so older data renders correctly.
const STATUS_COLOR: Record<string, string> = {
  draft:        "bg-slate-100 text-slate-600",
  settled:      "bg-emerald-100 text-emerald-700",
  cancelled:    "bg-slate-100 text-slate-400",
  submitted:    "bg-blue-100 text-blue-700",
  under_review: "bg-amber-100 text-amber-700",
  approved:     "bg-green-100 text-green-700",
  rejected:     "bg-red-100 text-red-600",
};

export function ReturnsDashboardView() {
  const currency = useCurrency();
  const [claims, setClaims] = useState<ReturnClaim[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [showNew, setShowNew] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (typeFilter !== "all") params.set("claim_type", typeFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);
    const res = await fetch(`/api/claims?${params}`);
    if (res.ok) {
      const json = await res.json();
      const all: ReturnClaim[] = json.data || [];
      const returnsOnly = all.filter(
        (c) => c.claim_type === "customer" || c.claim_type === "supplier"
      );
      setClaims(returnsOnly);
      setTotal(returnsOnly.length);
    }
    setLoading(false);
  }, [typeFilter, statusFilter]);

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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="crm-title text-2xl font-semibold text-slate-900 flex items-center gap-2">
            <RotateCcw className="h-6 w-6 text-indigo-600" />
            Returns
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">Customer after-sales and supplier quality returns</p>
        </div>
        <Button onClick={() => setShowNew(true)} className="bg-indigo-600 hover:bg-indigo-700 text-white">
          <Plus className="h-4 w-4 mr-2" />
          New Return
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: "Total Returns", value: total, color: "text-slate-900" },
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
            placeholder="Search returns…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white"
        >
          <option value="all">All Types</option>
          <option value="customer">Customer</option>
          <option value="supplier">Supplier</option>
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

      {/* Returns list */}
      {loading ? (
        <div className="flex items-center gap-2 text-slate-500 text-sm p-6">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading returns…
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-slate-400">
          <RotateCcw className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p>No returns found</p>
          <Button size="sm" className="mt-3 bg-indigo-600 hover:bg-indigo-700 text-white" onClick={() => setShowNew(true)}>
            <Plus className="h-4 w-4 mr-1" /> Create first return
          </Button>
        </div>
      ) : (
        <div className="crm-shell rounded-2xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50">
                <th className="text-left p-3 font-medium text-slate-600">Return #</th>
                <th className="text-left p-3 font-medium text-slate-600">Type</th>
                <th className="text-left p-3 font-medium text-slate-600">Title</th>
                <th className="text-left p-3 font-medium text-slate-600">Contact / Supplier</th>
                <th className="text-left p-3 font-medium text-slate-600">Amount</th>
                <th className="text-left p-3 font-medium text-slate-600">Status</th>
                <th className="text-left p-3 font-medium text-slate-600">Date</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((claim) => {
                const TypeIcon = RETURN_TYPE_ICON[claim.claim_type] || User;
                return (
                  <tr key={claim.id} className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors">
                    <td className="p-3">
                      <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded font-mono">{claim.claim_number}</code>
                    </td>
                    <td className="p-3">
                      <Badge className={`text-xs flex items-center gap-1 w-fit ${RETURN_TYPE_COLOR[claim.claim_type]}`}>
                        <TypeIcon className="h-3 w-3" />
                        {claim.claim_type === "customer" ? "Customer" : "Supplier"}
                      </Badge>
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
                      <Badge className={`text-xs ${STATUS_COLOR[claim.status] || ""}`}>
                        {claim.status.replace("_", " ")}
                      </Badge>
                    </td>
                    <td className="p-3 text-slate-500 text-xs">
                      {new Date(claim.created_at).toLocaleDateString()}
                    </td>
                    <td className="p-3">
                      <Link href={`/dashboard/returns/${claim.id}`}>
                        <Button size="sm" variant="ghost" className="text-indigo-600 hover:text-indigo-700">
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {showNew && <NewReturnModal onClose={() => setShowNew(false)} onCreated={load} />}
    </div>
  );
}

interface PhotoPreview {
  file: File;
  preview: string;
}

function NewReturnModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({
    claim_type: "customer" as "customer" | "supplier",
    title: "",
    description: "",
    claimant_name: "",
    claim_reason: "defective",
    amount_claimed: "",
    reference_type: "",
  });
  const [photos, setPhotos] = useState<PhotoPreview[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleFilesSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    const newPhotos: PhotoPreview[] = [];
    for (const file of files) {
      if (!file.type.startsWith("image/")) {
        toast.error(`${file.name} is not an image`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        toast.error(`${file.name} exceeds 10 MB limit`);
        continue;
      }
      newPhotos.push({ file, preview: URL.createObjectURL(file) });
    }
    setPhotos((prev) => [...prev, ...newPhotos]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function removePhoto(idx: number) {
    setPhotos((prev) => {
      URL.revokeObjectURL(prev[idx].preview);
      return prev.filter((_, i) => i !== idx);
    });
  }

  async function submit() {
    if (!form.title) { toast.error("Title is required"); return; }
    if (photos.length === 0) { toast.error("Please upload at least one photo as evidence"); return; }

    setSaving(true);
    setUploadProgress("Creating return…");

    const res = await fetch("/api/claims", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        amount_claimed: parseFloat(form.amount_claimed) || 0,
        reference_type: form.reference_type || undefined,
      }),
    });

    if (!res.ok) {
      const e = await res.json();
      toast.error(e.error || "Failed to create return");
      setSaving(false);
      setUploadProgress("");
      return;
    }

    const created = await res.json();
    const claimId = created.data?.id || created.id;

    for (let i = 0; i < photos.length; i++) {
      setUploadProgress(`Uploading photo ${i + 1} of ${photos.length}…`);
      const fd = new FormData();
      fd.append("file", photos[i].file);
      await fetch(`/api/claims/${claimId}/attachments`, { method: "POST", body: fd });
    }

    setSaving(false);
    setUploadProgress("");
    toast.success("Return created with photo evidence");
    onCreated();
    onClose();
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl">
        <div className="flex items-center justify-between p-5 border-b border-slate-100">
          <h2 className="font-semibold text-slate-900">New Return</h2>
          <Button size="sm" variant="ghost" onClick={onClose}>✕</Button>
        </div>
        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          {/* Type selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(["customer", "supplier"] as const).map((type) => {
              const Icon = RETURN_TYPE_ICON[type];
              return (
                <button
                  key={type}
                  onClick={() => setForm((f) => ({ ...f, claim_type: type }))}
                  className={`flex flex-col items-center gap-1 p-3 rounded-xl border text-sm transition-colors ${
                    form.claim_type === type
                      ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                      : "border-slate-200 hover:border-slate-300 text-slate-600"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="capitalize text-xs">{type}</span>
                </button>
              );
            })}
          </div>

          <div>
            <label className="text-sm font-medium">Title *</label>
            <Input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Brief return description" className="mt-1" />
          </div>
          <div>
            <label className="text-sm font-medium">{form.claim_type === "customer" ? "Contact Name" : "Supplier Name"}</label>
            <Input value={form.claimant_name} onChange={(e) => setForm((f) => ({ ...f, claimant_name: e.target.value }))} className="mt-1" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-medium">Reason</label>
              <select
                value={form.claim_reason}
                onChange={(e) => setForm((f) => ({ ...f, claim_reason: e.target.value }))}
                className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2"
              >
                <option value="defective">Defective</option>
                <option value="wrong_item">Wrong Item</option>
                <option value="missing_item">Missing Item</option>
                <option value="short_delivery">Short Delivery</option>
                <option value="quality_issue">Quality Issue</option>
                <option value="warranty">Warranty</option>
                <option value="damage">Damage</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium">Amount</label>
              <Input type="number" value={form.amount_claimed} onChange={(e) => setForm((f) => ({ ...f, amount_claimed: e.target.value }))} placeholder="0.00" className="mt-1" />
            </div>
          </div>
          <div>
            <label className="text-sm font-medium">Description</label>
            <textarea
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              rows={3}
              className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2 resize-none"
              placeholder="Detailed description of the return…"
            />
          </div>
          <div>
            <label className="text-sm font-medium">Reference Type (optional)</label>
            <select
              value={form.reference_type}
              onChange={(e) => setForm((f) => ({ ...f, reference_type: e.target.value }))}
              className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2"
            >
              <option value="">— None —</option>
              <option value="sales_order">Sales Order</option>
              <option value="purchase_order">Purchase Order</option>
              <option value="manual">Manual</option>
            </select>
          </div>

          {/* Photo Evidence Upload */}
          <div>
            <label className="text-sm font-medium flex items-center gap-1.5">
              <Camera className="h-4 w-4 text-indigo-600" />
              Photo Evidence *
            </label>
            <p className="text-xs text-slate-400 mt-0.5 mb-2">Upload at least one photo as proof of return condition</p>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              capture="environment"
              onChange={handleFilesSelected}
              className="hidden"
            />

            {photos.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 mb-2">
                {photos.map((p, idx) => (
                  <div key={idx} className="relative group aspect-square rounded-lg overflow-hidden border border-slate-200">
                    <img src={p.preview} alt={`Photo ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removePhoto(idx)}
                      className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <X className="h-3 w-3" />
                    </button>
                    <div className="absolute bottom-0 left-0 right-0 bg-black/40 text-white text-[10px] px-1 py-0.5 truncate">
                      {p.file.name}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 p-4 border-2 border-dashed border-slate-300 rounded-xl text-sm text-slate-500 hover:border-indigo-400 hover:text-indigo-600 hover:bg-indigo-50/50 transition-colors"
            >
              <Camera className="h-5 w-5" />
              {photos.length === 0 ? "Take Photo or Upload Images" : "Add More Photos"}
            </button>
            {photos.length > 0 && (
              <p className="text-xs text-green-600 mt-1">{photos.length} photo{photos.length > 1 ? "s" : ""} ready</p>
            )}
          </div>
        </div>
        <div className="flex gap-3 p-5 border-t border-slate-100">
          {uploadProgress && <p className="text-xs text-indigo-600 self-center flex-1">{uploadProgress}</p>}
          <Button variant="outline" onClick={onClose} className="flex-1" disabled={saving}>Cancel</Button>
          <Button onClick={submit} disabled={saving} className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create Return"}
          </Button>
        </div>
      </div>
    </div>
  );
}
