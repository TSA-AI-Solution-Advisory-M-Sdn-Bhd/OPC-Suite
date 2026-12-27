"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useCurrency } from "@/hooks/useCurrency";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import Link from "next/link";
import {
  ArrowLeft, RotateCcw, CheckCircle, XCircle, Clock,
  DollarSign, Package, FileText, Loader2, Send, User, Building2,
  Camera, Plus, X, ZoomIn, Download, Trash2,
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

interface ClaimAttachment {
  id: string;
  file_name: string;
  file_url: string;
  file_type?: string;
  size_bytes?: number;
  signed_url?: string;
  created_at: string;
}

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

interface ReturnClaim {
  id: string;
  claim_number: string;
  claim_type: "customer" | "supplier";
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
  submitted_by?: string;
  approved_by?: string;
  submitted_at?: string;
  approved_at?: string;
  settled_at?: string;
  internal_notes?: string;
  created_at: string;
  claim_lines: ClaimLine[];
  claim_events: ClaimEvent[];
  claim_settlements: ClaimSettlement[];
}

// Solo workflow: collapsed status track. Legacy stages are still rendered if
// they appear on historical rows but are no longer reachable for new claims.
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

const TYPE_BADGE: Record<string, { icon: typeof User; style: string }> = {
  customer: { icon: User, style: "bg-blue-50 text-blue-700 border-blue-200" },
  supplier: { icon: Building2, style: "bg-purple-50 text-purple-700 border-purple-200" },
};

// Two-action flow for solo / OPC: settle the return or cancel it. Legacy
// intermediate states get funneled into the same options so old data clears.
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

export function ReturnDetailView({ claimId }: { claimId: string }) {
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const currency = useCurrency();
  const [claim, setClaim] = useState<ReturnClaim | null>(null);
  const [loading, setLoading] = useState(true);
  const [transitioning, setTransitioning] = useState(false);
  const [actionNotes, setActionNotes] = useState("");
  const [settleModal, setSettleModal] = useState(false);
  const [settleForm, setSettleForm] = useState({
    settlement_type: "refund",
    amount: "",
    payment_method: "bank_transfer",
    reference: "",
    notes: "",
  });
  const [settling, setSettling] = useState(false);
  const [attachments, setAttachments] = useState<ClaimAttachment[]>([]);
  const [attachLoading, setAttachLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const addPhotoRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/claims/${claimId}`);
    if (res.ok) setClaim(await res.json());
    setLoading(false);
  }, [claimId]);

  const loadAttachments = useCallback(async () => {
    setAttachLoading(true);
    const res = await fetch(`/api/claims/${claimId}/attachments`);
    if (res.ok) setAttachments(await res.json());
    setAttachLoading(false);
  }, [claimId]);

  useEffect(() => { load(); loadAttachments(); }, [load, loadAttachments]);

  async function uploadMorePhotos(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    let count = 0;
    for (const file of files) {
      if (!file.type.startsWith("image/")) { toast.error(`${file.name} is not an image`); continue; }
      if (file.size > 10 * 1024 * 1024) { toast.error(`${file.name} exceeds 10 MB`); continue; }
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/claims/${claimId}/attachments`, { method: "POST", body: fd });
      if (res.ok) count++;
    }
    setUploading(false);
    if (count > 0) {
      toast.success(`${count} photo${count > 1 ? "s" : ""} uploaded`);
      loadAttachments();
    }
    if (addPhotoRef.current) addPhotoRef.current.value = "";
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
      toast.success(`Return ${to.replace("_", " ")}`);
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
      toast.success("Return settled");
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
    return <div className="text-slate-500 p-8">Return not found.</div>;
  }

  const actions = NEXT_ACTIONS[claim.status] || [];
  const currentStepIdx = STATUS_STEPS.indexOf(claim.status);
  const typeMeta = TYPE_BADGE[claim.claim_type] || TYPE_BADGE.customer;
  const TypeIcon = typeMeta.icon;

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Back */}
      <Link href="/dashboard/returns" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 transition-colors">
        <ArrowLeft className="h-4 w-4" />
        Returns
      </Link>

      <AlertDialog open={confirmDelete} onOpenChange={(open) => { if (!deleting) setConfirmDelete(open); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this return?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes{" "}
              <span className="font-medium text-slate-800">{claim.claim_number}</span> — {claim.title},
              along with its lines and attached photos. This cannot be undone.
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
                  toast.error(body?.error ?? "Failed to delete return");
                  setDeleting(false);
                  return;
                }
                toast.success("Return deleted");
                router.push("/dashboard/returns");
                router.refresh();
              }}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
            >
              {deleting ? (<><Loader2 className="h-4 w-4 animate-spin mr-1.5" /> Deleting…</>) : "Delete return"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Header */}
      <div className="crm-shell rounded-2xl p-5">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-3">
              <RotateCcw className="h-5 w-5 text-indigo-600" />
              <code className="text-sm bg-slate-100 px-2 py-1 rounded font-mono">{claim.claim_number}</code>
              <Badge className={`text-xs ${STATUS_COLOR[claim.status]}`}>{claim.status.replace("_", " ")}</Badge>
              <Badge className={`text-xs flex items-center gap-1 ${typeMeta.style}`}>
                <TypeIcon className="h-3 w-3" />
                {claim.claim_type === "customer" ? "Customer" : "Supplier"}
              </Badge>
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
            {/* The API only permits deleting a draft claim — once it is settled
                or cancelled the money has been accounted for. */}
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
        </div>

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
        {/* Main info — 2 cols */}
        <div className="col-span-2 space-y-4">
          {/* Return details */}
          <Card className="rounded-2xl border-slate-200/80">
            <CardHeader className="pb-2 px-5">
              <CardTitle className="text-sm text-slate-700">Return Details</CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400">{claim.claim_type === "customer" ? "Contact" : "Supplier"}</label>
                  <div className="text-sm font-medium text-slate-800">{claim.claimant_name || "—"}</div>
                  {claim.claimant_email && <div className="text-xs text-slate-500">{claim.claimant_email}</div>}
                </div>
                <div>
                  <label className="text-xs text-slate-400">Reason</label>
                  <div className="text-sm text-slate-800 capitalize">{claim.claim_reason.replace(/_/g, " ")}</div>
                </div>
                {claim.reference_type && (
                  <div>
                    <label className="text-xs text-slate-400">Reference</label>
                    <div className="text-sm text-slate-800 capitalize">{claim.reference_type.replace(/_/g, " ")}</div>
                  </div>
                )}
                <div>
                  <label className="text-xs text-slate-400">Created</label>
                  <div className="text-sm text-slate-800">{new Date(claim.created_at).toLocaleDateString()}</div>
                </div>
              </div>
              {claim.internal_notes && (
                <div>
                  <label className="text-xs text-slate-400">Internal Notes</label>
                  <p className="text-sm text-slate-700 mt-0.5">{claim.internal_notes}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Return lines */}
          {claim.claim_lines.length > 0 && (
            <Card className="rounded-2xl border-slate-200/80">
              <CardHeader className="pb-2 px-5">
                <CardTitle className="text-sm text-slate-700 flex items-center gap-2">
                  <Package className="h-4 w-4 text-slate-500" />
                  Return Lines
                </CardTitle>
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

          {/* Photo Evidence */}
          <Card className="rounded-2xl border-slate-200/80">
            <CardHeader className="pb-2 px-5">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm text-slate-700 flex items-center gap-2">
                  <Camera className="h-4 w-4 text-indigo-600" />
                  Photo Evidence
                  {attachments.length > 0 && (
                    <Badge className="bg-indigo-100 text-indigo-700 text-xs ml-1">{attachments.length}</Badge>
                  )}
                </CardTitle>
                <div>
                  <input
                    ref={addPhotoRef}
                    type="file"
                    accept="image/*"
                    multiple
                    capture="environment"
                    onChange={uploadMorePhotos}
                    className="hidden"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => addPhotoRef.current?.click()}
                    disabled={uploading}
                    className="text-xs"
                  >
                    {uploading ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <Plus className="h-3 w-3 mr-1" />}
                    Add Photo
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="px-5 pb-5">
              {attachLoading ? (
                <div className="flex items-center gap-2 text-sm text-slate-400 py-4">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading photos…
                </div>
              ) : attachments.length === 0 ? (
                <button
                  type="button"
                  onClick={() => addPhotoRef.current?.click()}
                  className="w-full flex flex-col items-center gap-2 py-8 border-2 border-dashed border-slate-200 rounded-xl text-slate-400 hover:border-indigo-400 hover:text-indigo-500 transition-colors"
                >
                  <Camera className="h-8 w-8" />
                  <span className="text-sm">No photos yet — click to upload</span>
                </button>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {attachments.map((att) => {
                    const url = att.signed_url || att.file_url;
                    const isImage = att.file_type?.startsWith("image/");
                    return (
                      <div
                        key={att.id}
                        className="group relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-50"
                      >
                        {isImage ? (
                          <img src={url} alt={att.file_name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <FileText className="h-8 w-8 text-slate-300" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100">
                          {isImage && (
                            <button
                              type="button"
                              onClick={() => setPreviewUrl(url)}
                              className="bg-white/90 rounded-full p-1.5 hover:bg-white"
                            >
                              <ZoomIn className="h-4 w-4 text-slate-700" />
                            </button>
                          )}
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="bg-white/90 rounded-full p-1.5 hover:bg-white"
                          >
                            <Download className="h-4 w-4 text-slate-700" />
                          </a>
                        </div>
                        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent p-2">
                          <p className="text-[10px] text-white truncate">{att.file_name}</p>
                          <p className="text-[9px] text-white/70">{new Date(att.created_at).toLocaleDateString()}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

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
                      <div className="text-sm font-medium capitalize">{s.settlement_type.replace(/_/g, " ")}</div>
                      {s.payment_method && <div className="text-xs text-slate-500 capitalize">{s.payment_method.replace(/_/g, " ")}</div>}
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

        {/* Sidebar — actions + timeline */}
        <div className="space-y-4">
          {/* Actions */}
          {(actions.length > 0 || claim.status === "approved") && (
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
                {actions.map((action) => (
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
                {claim.status === "approved" && (
                  <Button
                    onClick={() => setSettleModal(true)}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                    size="sm"
                  >
                    <DollarSign className="h-3 w-3 mr-1" />
                    Settle Return
                  </Button>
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
                        {event.event_type === "created" && "Return Created"}
                        {event.event_type === "status_change" && `→ ${(event.to_status || "").replace(/_/g, " ")}`}
                        {event.event_type === "settled" && "Return Settled"}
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

      {/* Photo preview lightbox */}
      {previewUrl && (
        <div
          className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <button
            type="button"
            className="absolute top-4 right-4 text-white/80 hover:text-white"
            onClick={() => setPreviewUrl(null)}
          >
            <X className="h-8 w-8" />
          </button>
          <img
            src={previewUrl}
            alt="Preview"
            className="max-w-full max-h-[90vh] rounded-lg shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Settle modal */}
      {settleModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <h2 className="font-semibold text-slate-900 flex items-center gap-2">
                <DollarSign className="h-5 w-5 text-emerald-600" />
                Settle Return
              </h2>
              <Button size="sm" variant="ghost" onClick={() => setSettleModal(false)}>✕</Button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-sm font-medium">Settlement Type</label>
                <select
                  value={settleForm.settlement_type}
                  onChange={(e) => setSettleForm((f) => ({ ...f, settlement_type: e.target.value }))}
                  className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="refund">Refund</option>
                  <option value="credit_note">Credit Note</option>
                  <option value="return_to_stock">Return to Stock</option>
                  <option value="replacement">Replacement</option>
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
                    <option value="cash">Cash</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="credit_card">Credit Card</option>
                    <option value="ewallet">E-Wallet</option>
                    <option value="voucher">Voucher</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-sm font-medium">Reference</label>
                <Input
                  value={settleForm.reference}
                  onChange={(e) => setSettleForm((f) => ({ ...f, reference: e.target.value }))}
                  placeholder="Transaction / voucher ref"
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
            </div>
            <div className="flex gap-3 p-5 border-t border-slate-100">
              <Button variant="outline" onClick={() => setSettleModal(false)} className="flex-1">Cancel</Button>
              <Button onClick={settle} disabled={settling} className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white">
                {settling ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm Settlement"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
