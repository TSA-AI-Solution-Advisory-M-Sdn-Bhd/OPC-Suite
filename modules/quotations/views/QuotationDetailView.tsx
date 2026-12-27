"use client";

import { useState, useEffect, useCallback } from "react";
import { useCurrency } from "@/hooks/useCurrency";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, Edit2, Send, Trash2, Eye, CheckCircle2,
  XCircle, ArrowRightLeft, Loader2, User, FileText,
  Package, Clock, Calendar, Mail, Phone, Building2,
  Printer, Download,
} from "lucide-react";

interface QuotationItem {
  id: string;
  description: string;
  quantity: number;
  unit_price: number;
  discount: number;
}

interface Quotation {
  id: string;
  quotation_number: string;
  title: string;
  status: string;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  contact_company: string | null;
  currency: string;
  subtotal: number;
  discount_type: string;
  discount_value: number;
  discount_amount: number;
  tax_rate: number;
  tax_amount: number;
  total: number;
  valid_until: string | null;
  template: string | null;
  notes: string | null;
  terms: string | null;
  items: QuotationItem[];
  sales_order_id: string | null;
  project_id: string | null;
  service_job_id: string | null;
  projects: { id: string; project_number: string; title: string } | null;
  service_jobs: { id: string; title: string } | null;
  created_at: string;
  sent_at: string | null;
  viewed_at: string | null;
  accepted_at: string | null;
  rejected_at: string | null;
  converted_at: string | null;
}

const STATUS_COLOR: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600",
  sent: "bg-blue-100 text-blue-700",
  viewed: "bg-amber-100 text-amber-700",
  accepted: "bg-green-100 text-green-700",
  rejected: "bg-red-100 text-red-600",
  expired: "bg-gray-100 text-gray-500",
  converted: "bg-indigo-100 text-indigo-700",
};

interface TimelineEntry {
  label: string;
  date: string | null;
  icon: React.ElementType;
  color: string;
}

export function QuotationDetailView({ quotationId }: { quotationId: string }) {
  const router = useRouter();
  const currency = useCurrency();
  const [quotation, setQuotation] = useState<Quotation | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/quotations/${quotationId}`);
      if (!res.ok) throw new Error("Failed to load");
      setQuotation(await res.json());
    } catch {
      toast.error("Failed to load quotation");
    } finally {
      setLoading(false);
    }
  }, [quotationId]);

  useEffect(() => { load(); }, [load]);

  async function updateStatus(newStatus: string) {
    setActionLoading(newStatus);
    try {
      const res = await fetch(`/api/quotations/${quotationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) throw new Error("Failed to update status");
      toast.success(`Quotation marked as ${newStatus}`);
      load();
    } catch {
      toast.error("Failed to update status");
    } finally {
      setActionLoading(null);
    }
  }

  async function deleteQuotation() {
    if (!confirm("Are you sure you want to delete this quotation?")) return;
    setActionLoading("delete");
    try {
      const res = await fetch(`/api/quotations/${quotationId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete");
      toast.success("Quotation deleted");
      router.push("/dashboard/quotations");
    } catch {
      toast.error("Failed to delete quotation");
    } finally {
      setActionLoading(null);
    }
  }

  async function convertToSalesOrder() {
    setActionLoading("convert");
    try {
      const res = await fetch(`/api/quotations/${quotationId}/convert`, { method: "POST" });
      if (!res.ok) throw new Error("Failed to convert");
      toast.success("Converted to Sales Order");
      load();
    } catch {
      toast.error("Failed to convert");
    } finally {
      setActionLoading(null);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-slate-500 text-sm p-12 justify-center">
        <Loader2 className="h-5 w-5 animate-spin" /> Loading quotation…
      </div>
    );
  }

  if (!quotation) {
    return (
      <div className="text-center py-16 text-slate-400">
        <FileText className="h-12 w-12 mx-auto mb-3 opacity-30" />
        <p>Quotation not found</p>
        <Link href="/dashboard/quotations">
          <Button variant="outline" size="sm" className="mt-3">
            <ArrowLeft className="h-4 w-4 mr-1" /> Back to list
          </Button>
        </Link>
      </div>
    );
  }

  const q = quotation;
  const cur = q.currency || currency;

  const timeline: TimelineEntry[] = [
    { label: "Created", date: q.created_at, icon: Calendar, color: "text-slate-500" },
    { label: "Sent", date: q.sent_at, icon: Send, color: "text-blue-600" },
    { label: "Viewed", date: q.viewed_at, icon: Eye, color: "text-amber-600" },
    { label: "Accepted", date: q.accepted_at, icon: CheckCircle2, color: "text-green-600" },
    { label: "Rejected", date: q.rejected_at, icon: XCircle, color: "text-red-600" },
    { label: "Converted", date: q.converted_at, icon: ArrowRightLeft, color: "text-indigo-600" },
  ].filter((entry) => entry.date);

  const itemSubtotal = (item: QuotationItem) =>
    item.quantity * item.unit_price * (1 - item.discount / 100);

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex items-start gap-3 flex-wrap">
        <Link href="/dashboard/quotations">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-1" /> Back
          </Button>
        </Link>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <code className="text-sm bg-slate-100 px-2 py-0.5 rounded font-mono">
              {q.quotation_number}
            </code>
            <Badge className={`text-xs ${STATUS_COLOR[q.status] ?? ""}`}>
              {q.status}
            </Badge>
          </div>
          <h1 className="text-2xl font-semibold text-slate-900 mt-1 truncate">{q.title}</h1>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap gap-2">
        {q.status === "draft" && (
          <>
            <Link href={`/dashboard/quotations/${q.id}`}>
              <Button variant="outline" size="sm">
                <Edit2 className="h-4 w-4 mr-1.5" /> Edit
              </Button>
            </Link>
            <Button
              size="sm"
              onClick={() => updateStatus("sent")}
              disabled={!!actionLoading}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {actionLoading === "sent" ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Send className="h-4 w-4 mr-1.5" />}
              Send
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={deleteQuotation}
              disabled={!!actionLoading}
              className="text-red-600 border-red-200 hover:bg-red-50"
            >
              {actionLoading === "delete" ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Trash2 className="h-4 w-4 mr-1.5" />}
              Delete
            </Button>
          </>
        )}

        {q.status === "sent" && (
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() => updateStatus("viewed")}
              disabled={!!actionLoading}
            >
              {actionLoading === "viewed" ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Eye className="h-4 w-4 mr-1.5" />}
              Mark as Viewed
            </Button>
            <Button
              size="sm"
              onClick={() => updateStatus("accepted")}
              disabled={!!actionLoading}
              className="bg-green-600 hover:bg-green-700 text-white"
            >
              {actionLoading === "accepted" ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <CheckCircle2 className="h-4 w-4 mr-1.5" />}
              Accept
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => updateStatus("rejected")}
              disabled={!!actionLoading}
              className="text-red-600 border-red-200 hover:bg-red-50"
            >
              {actionLoading === "rejected" ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <XCircle className="h-4 w-4 mr-1.5" />}
              Reject
            </Button>
          </>
        )}

        {q.status === "accepted" && (
          <Button
            size="sm"
            onClick={convertToSalesOrder}
            disabled={!!actionLoading}
            className="bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            {actionLoading === "convert" ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <ArrowRightLeft className="h-4 w-4 mr-1.5" />}
            Convert to Sales Order
          </Button>
        )}

        {q.status === "converted" && q.sales_order_id && (
          <Link href={`/dashboard/sales-orders/${q.sales_order_id}`}>
            <Button size="sm" variant="outline" className="text-indigo-600 border-indigo-200 hover:bg-indigo-50">
              <ArrowRightLeft className="h-4 w-4 mr-1.5" /> View Sales Order
            </Button>
          </Link>
        )}

        <div className="w-px h-6 bg-slate-200 hidden sm:block" />

        <Button
          size="sm"
          variant="outline"
          onClick={() => window.open(`/api/quotations/${q.id}/preview`, "_blank")}
        >
          <Printer className="h-4 w-4 mr-1.5" /> Preview
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => window.open(`/api/quotations/${q.id}/preview?pdf=1`, "_blank")}
        >
          <Download className="h-4 w-4 mr-1.5" /> Download PDF
        </Button>
      </div>

      {/* Client Info */}
      <Card className="rounded-2xl">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <User className="h-4 w-4 text-indigo-600" />
            Client Information
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex items-center gap-2 text-sm">
              <User className="h-4 w-4 text-slate-400" />
              <span className="text-slate-700 font-medium">{q.contact_name ?? "—"}</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Mail className="h-4 w-4 text-slate-400" />
              <span className="text-slate-600">{q.contact_email ?? "—"}</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Phone className="h-4 w-4 text-slate-400" />
              <span className="text-slate-600">{q.contact_phone ?? "—"}</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Building2 className="h-4 w-4 text-slate-400" />
              <span className="text-slate-600">{q.contact_company ?? "—"}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Linked Project / Service Job */}
      {(q.projects || q.service_jobs) && (
        <Card className="rounded-2xl">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <FileText className="h-4 w-4 text-indigo-600" />
              Linked To
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {q.projects && (
                <div className="space-y-1">
                  <div className="text-xs text-slate-500">Project</div>
                  <div className="text-sm font-medium">{q.projects.title}</div>
                  <div className="text-xs text-slate-400 font-mono">{q.projects.project_number}</div>
                  <Link href={`/dashboard/projects/${q.projects.id}`} className="text-blue-600 text-xs inline-flex items-center gap-1 mt-1">
                    View Project
                  </Link>
                </div>
              )}
              {q.service_jobs && (
                <div className="space-y-1">
                  <div className="text-xs text-slate-500">Service Job</div>
                  <div className="text-sm font-medium">{q.service_jobs.title}</div>
                  <Link href={`/dashboard/service-planning/${q.service_jobs.id}`} className="text-blue-600 text-xs inline-flex items-center gap-1 mt-1">
                    View Service Job
                  </Link>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Items */}
      <Card className="rounded-2xl">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Package className="h-4 w-4 text-indigo-600" />
            Line Items
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50">
                <th className="text-left p-3 font-medium text-slate-600">Description</th>
                <th className="text-center p-3 font-medium text-slate-600 w-16">Qty</th>
                <th className="text-right p-3 font-medium text-slate-600 w-28">Unit Price</th>
                <th className="text-center p-3 font-medium text-slate-600 w-16">Disc %</th>
                <th className="text-right p-3 font-medium text-slate-600 w-28">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {(q.items ?? []).map((item, idx) => (
                <tr key={item.id ?? idx} className="border-b border-slate-50">
                  <td className="p-3 text-slate-800">{item.description}</td>
                  <td className="p-3 text-center text-slate-600">{item.quantity}</td>
                  <td className="p-3 text-right font-mono text-slate-600">
                    {cur} {Number(item.unit_price).toFixed(2)}
                  </td>
                  <td className="p-3 text-center text-slate-500">
                    {item.discount > 0 ? `${item.discount}%` : "—"}
                  </td>
                  <td className="p-3 text-right font-mono text-slate-800">
                    {cur} {itemSubtotal(item).toFixed(2)}
                  </td>
                </tr>
              ))}
              {(!q.items || q.items.length === 0) && (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-400">
                    No line items
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Summary */}
      <Card className="rounded-2xl">
        <CardContent className="pt-6 space-y-2">
          <div className="flex justify-between text-sm text-slate-600">
            <span>Subtotal</span>
            <span className="font-mono">{cur} {Number(q.subtotal).toFixed(2)}</span>
          </div>
          {Number(q.discount_amount) > 0 && (
            <div className="flex justify-between text-sm text-red-600">
              <span>
                Discount
                {q.discount_type === "percentage" ? ` (${q.discount_value}%)` : ""}
              </span>
              <span className="font-mono">-{cur} {Number(q.discount_amount).toFixed(2)}</span>
            </div>
          )}
          {Number(q.tax_amount) > 0 && (
            <div className="flex justify-between text-sm text-slate-600">
              <span>Tax ({q.tax_rate}%)</span>
              <span className="font-mono">{cur} {Number(q.tax_amount).toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between text-lg font-bold text-slate-900 pt-3 border-t border-slate-200">
            <span>Total</span>
            <span className="font-mono">{cur} {Number(q.total).toFixed(2)}</span>
          </div>
        </CardContent>
      </Card>

      {/* Notes & Terms */}
      {(q.notes || q.terms) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {q.notes && (
            <Card className="rounded-2xl">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-slate-600">Notes</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-slate-700 whitespace-pre-wrap">{q.notes}</p>
              </CardContent>
            </Card>
          )}
          {q.terms && (
            <Card className="rounded-2xl">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-slate-600">Terms & Conditions</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-slate-700 whitespace-pre-wrap">{q.terms}</p>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Timeline */}
      {timeline.length > 0 && (
        <Card className="rounded-2xl">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Clock className="h-4 w-4 text-indigo-600" />
              Timeline
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="relative space-y-4 pl-6">
              <div className="absolute left-[11px] top-1 bottom-1 w-px bg-slate-200" />
              {timeline.map((entry) => {
                const Icon = entry.icon;
                return (
                  <div key={entry.label} className="relative flex items-start gap-3">
                    <div className="absolute -left-6 w-[22px] h-[22px] rounded-full bg-white border-2 border-slate-200 flex items-center justify-center">
                      <Icon className={`h-3 w-3 ${entry.color}`} />
                    </div>
                    <div className="pt-0.5">
                      <div className="text-sm font-medium text-slate-800">{entry.label}</div>
                      <div className="text-xs text-slate-400">
                        {new Date(entry.date!).toLocaleString()}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
