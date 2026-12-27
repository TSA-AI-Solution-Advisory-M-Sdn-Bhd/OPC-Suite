"use client";

import { useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { format, formatDistanceToNow } from "date-fns";
import {
  ArrowLeft, Plus, Trash2, Edit2, Check, X, ChevronRight,
  FileText, User, Calendar, Package, DollarSign, Zap, AlertTriangle,
  Printer, Truck, CreditCard, RefreshCw, Copy, ExternalLink,
  MapPin, Clock, CalendarClock, FolderKanban,
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { normalizeCarrierCode, COMMON_CARRIERS } from "@/lib/tracking/providers";
import { useCompanyInfo } from "@/hooks/useCompanyInfo";
import { buildLetterheadHTML } from "@/lib/templates/letterhead";

interface ShipmentTracking {
  id: string;
  tracking_number: string;
  carrier: string;
  carrier_code: string | null;
  current_status: string;
  estimated_delivery: string | null;
  last_checked_at: string | null;
  tracking_url: string | null;
  tracking_events: Array<{
    timestamp: string;
    status: string;
    description: string;
    location: string;
  }>;
}

interface SOItem {
  id: string;
  description: string;
  qty: number;
  unit_price: number;
  discount_pct: number;
  total: number;
  products?: { name: string; sku: string | null } | null;
}

interface Contact { id: string; name: string; email: string | null; phone?: string | null }

interface SalesOrder {
  id: string;
  so_number: string;
  status: string;
  order_date: string;
  delivery_date: string | null;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  currency: string;
  shipping_address: string | null;
  billing_address: string | null;
  notes: string | null;
  customer_po_number: string | null;
  salesperson: string | null;
  payment_terms: string | null;
  reference_number: string | null;
  priority: string | null;
  tracking_number: string | null;
  carrier: string | null;
  amount_paid: number;
  freight_charges: number;
  contacts?: Contact | null;
  sales_order_items?: SOItem[];
  automation_flags?: Record<string, unknown> | null;
}

interface Props {
  order: SalesOrder;
  products: { id: string; name: string; sku: string | null; price: number | null }[];
}

const STATUS_FLOW = ["draft", "confirmed", "processing", "shipped", "delivered"];
const STATUS_COLORS: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600",
  confirmed: "bg-blue-100 text-blue-700",
  processing: "bg-indigo-100 text-indigo-700",
  shipped: "bg-amber-100 text-amber-700",
  delivered: "bg-green-100 text-green-700",
  cancelled: "bg-red-100 text-red-700",
};
const NEXT_ACTION: Record<string, string> = {
  draft: "confirmed",
  confirmed: "processing",
  processing: "shipped",
  shipped: "delivered",
};

function fmt(n: number, currency = "USD") {
  return `${currency} ${Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const TRACKING_STATUS_CONFIG: Record<string, { label: string; color: string; dotColor: string }> = {
  pending:           { label: "Pending",           color: "bg-slate-100 text-slate-600",    dotColor: "bg-slate-400" },
  info_received:     { label: "Info Received",     color: "bg-sky-100 text-sky-700",        dotColor: "bg-sky-500" },
  in_transit:        { label: "In Transit",        color: "bg-blue-100 text-blue-700",      dotColor: "bg-blue-500" },
  out_for_delivery:  { label: "Out for Delivery",  color: "bg-amber-100 text-amber-700",    dotColor: "bg-amber-500" },
  delivered:         { label: "Delivered",         color: "bg-green-100 text-green-700",    dotColor: "bg-green-500" },
  exception:         { label: "Exception",         color: "bg-red-100 text-red-700",        dotColor: "bg-red-500" },
  expired:           { label: "Expired",           color: "bg-slate-100 text-slate-500",    dotColor: "bg-slate-400" },
  unknown:           { label: "Unknown",           color: "bg-slate-100 text-slate-500",    dotColor: "bg-slate-400" },
};

export function SalesOrderDetailView({ order: initialOrder, products }: Props) {
  const router = useRouter();
  const companyInfo = useCompanyInfo();
  const [order, setOrder] = useState(initialOrder);
  const [items, setItems] = useState<SOItem[]>(initialOrder.sales_order_items ?? []);
  const [transitioning, setTransitioning] = useState(false);
  const [editingItem, setEditingItem] = useState<string | null>(null);
  const [editBuf, setEditBuf] = useState<Partial<SOItem>>({});
  const [addOpen, setAddOpen] = useState(false);
  const [newItem, setNewItem] = useState({ description: "", qty: "1", unit_price: "", discount_pct: "0", product_id: "" });
  const [savingItem, setSavingItem] = useState(false);
  const [notesEdit, setNotesEdit] = useState(false);
  const [notesVal, setNotesVal] = useState(order.notes ?? "");

  // Tracking state
  const [trackings, setTrackings] = useState<ShipmentTracking[]>([]);
  const [showAddTracking, setShowAddTracking] = useState(false);
  const [trackingForm, setTrackingForm] = useState({ tracking_number: "", carrier: "" });
  const [savingTracking, setSavingTracking] = useState(false);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [expandedTracking, setExpandedTracking] = useState<string | null>(null);

  const fetchTrackings = useCallback(async () => {
    const res = await fetch(`/api/tracking?sales_order_id=${initialOrder.id}`);
    if (res.ok) setTrackings(await res.json());
  }, [initialOrder.id]);

  useEffect(() => { fetchTrackings(); }, [fetchTrackings]);

  async function addTracking() {
    if (!trackingForm.tracking_number || !trackingForm.carrier) {
      toast.error("Tracking number and carrier are required");
      return;
    }
    setSavingTracking(true);
    try {
      const res = await fetch("/api/tracking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sales_order_id: order.id,
          tracking_number: trackingForm.tracking_number.trim(),
          carrier: trackingForm.carrier,
          carrier_code: normalizeCarrierCode(trackingForm.carrier),
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      toast.success("Tracking added");
      setShowAddTracking(false);
      setTrackingForm({ tracking_number: "", carrier: "" });
      fetchTrackings();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to add tracking");
    } finally {
      setSavingTracking(false);
    }
  }

  async function refreshTracking(id: string) {
    setRefreshingId(id);
    try {
      const res = await fetch(`/api/tracking/${id}/refresh`, { method: "POST" });
      if (!res.ok) {
        const err = await res.json();
        toast.error(err.error ?? "Refresh failed");
        return;
      }
      toast.success("Tracking updated");
      fetchTrackings();
      setExpandedTracking(id);
    } catch {
      toast.error("Failed to refresh tracking");
    } finally {
      setRefreshingId(null);
    }
  }

  async function deleteTracking(id: string) {
    if (!confirm("Remove this tracking?")) return;
    const res = await fetch(`/api/tracking/${id}`, { method: "DELETE" });
    if (res.ok) { toast.success("Removed"); fetchTrackings(); }
    else toast.error("Failed to remove");
  }

  function copyToClipboard(text: string) {
    navigator.clipboard.writeText(text);
    toast.success("Copied");
  }

  const subtotal = items.reduce((s, i) => s + Number(i.total), 0);
  const freight = Number(order.freight_charges ?? 0);
  const total = subtotal + freight;
  const amountPaid = Number(order.amount_paid ?? 0);
  const balanceDue = total - amountPaid;

  function handlePrint() {
    const itemRows = items.map((item) => `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0">${item.description}${item.products ? `<br><small style="color:#94a3b8">${item.products.name}</small>` : ""}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;text-align:right">${Number(item.qty).toLocaleString()}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;text-align:right">${Number(item.unit_price).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;text-align:right">${Number(item.discount_pct) > 0 ? item.discount_pct + "%" : "—"}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:600">${fmt(Number(item.total), order.currency)}</td>
      </tr>`).join("");

    const soBody = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:20px">
        <div>
          <span style="display:inline-block;padding:3px 10px;border-radius:4px;background:#e2e8f0;font-size:11px;font-weight:600;text-transform:uppercase">${order.status}</span>
          <p style="color:#64748b;margin:4px 0;font-size:12px">Date: ${order.order_date ? format(new Date(order.order_date), "dd MMM yyyy") : "—"}</p>
        </div>
      </div>
      <div style="display:flex;gap:40px;margin-bottom:20px">
        <div><strong style="font-size:11px;text-transform:uppercase;color:#64748b">Customer</strong><br>${order.contacts?.name ?? "—"}<br>${order.contacts?.email ?? ""}<br>${order.contacts?.phone ?? ""}</div>
        ${order.shipping_address ? `<div><strong style="font-size:11px;text-transform:uppercase;color:#64748b">Ship To</strong><br>${order.shipping_address}</div>` : ""}
        ${order.billing_address ? `<div><strong style="font-size:11px;text-transform:uppercase;color:#64748b">Bill To</strong><br>${order.billing_address}</div>` : ""}
      </div>
      <table><thead><tr><th>Description</th><th style="text-align:right;width:70px">Qty</th><th style="text-align:right;width:100px">Unit Price</th><th style="text-align:right;width:60px">Disc%</th><th style="text-align:right;width:100px">Total</th></tr></thead>
        <tbody>${itemRows}</tbody></table>
      <table style="width:280px;margin-left:auto;margin-top:12px">
        <tr><td style="padding:4px 12px">Subtotal</td><td style="text-align:right;padding:4px 12px">${fmt(subtotal, order.currency)}</td></tr>
        ${Number(order.discount) > 0 ? `<tr><td style="padding:4px 12px">Discount</td><td style="text-align:right;padding:4px 12px;color:#d97706">- ${fmt(order.discount, order.currency)}</td></tr>` : ""}
        ${Number(order.tax) > 0 ? `<tr><td style="padding:4px 12px">Tax</td><td style="text-align:right;padding:4px 12px">${fmt(order.tax, order.currency)}</td></tr>` : ""}
        ${freight > 0 ? `<tr><td style="padding:4px 12px">Freight</td><td style="text-align:right;padding:4px 12px">${fmt(freight, order.currency)}</td></tr>` : ""}
        <tr><td style="padding:4px 12px;font-size:15px;font-weight:700;border-top:2px solid #1e293b"><strong>Total</strong></td><td style="text-align:right;padding:4px 12px;font-size:15px;font-weight:700;border-top:2px solid #1e293b"><strong>${fmt(total, order.currency)}</strong></td></tr>
        ${amountPaid > 0 ? `<tr><td style="padding:4px 12px">Amount Paid</td><td style="text-align:right;padding:4px 12px;color:#059669">${fmt(amountPaid, order.currency)}</td></tr><tr><td style="padding:4px 12px"><strong>Balance Due</strong></td><td style="text-align:right;padding:4px 12px;font-weight:700;color:${balanceDue > 0 ? "#dc2626" : "#059669"}">${fmt(balanceDue, order.currency)}</td></tr>` : ""}
      </table>
      ${order.payment_terms ? `<p style="margin-top:16px;font-size:11px;color:#94a3b8">Payment Terms: ${order.payment_terms}</p>` : ""}
      ${order.notes ? `<p style="margin-top:12px;font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:12px"><strong>Notes:</strong> ${order.notes}</p>` : ""}
      ${order.tracking_number ? `<p style="font-size:11px;color:#64748b">Tracking: ${order.carrier ?? ""} ${order.tracking_number}</p>` : ""}`;

    const html = buildLetterheadHTML(companyInfo, soBody, {
      title: "SALES ORDER",
      subtitle: order.so_number,
    });

    const printWindow = window.open("", "_blank");
    if (printWindow) {
      printWindow.document.write(html);
      printWindow.document.close();
      printWindow.onload = () => { printWindow.print(); printWindow.close(); };
    }
  }

  const handleTransition = useCallback(async (toStatus: string) => {
    setTransitioning(true);
    const res = await fetch(`/api/sales-orders/${order.id}/transition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to_status: toStatus }),
    });
    setTransitioning(false);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error ?? "Transition failed");
      return;
    }
    const updated = await res.json();
    setOrder((prev) => ({ ...prev, status: updated.status, automation_flags: updated.automation_flags, amount_paid: updated.amount_paid }));
    toast.success(`Order → ${updated.status}`);
  }, [order.id]);

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!newItem.description.trim() || !newItem.unit_price) { toast.error("Description and price required"); return; }
    setSavingItem(true);
    const body: Record<string, unknown> = {
      description: newItem.description,
      qty: Number(newItem.qty),
      unit_price: Number(newItem.unit_price),
      discount_pct: Number(newItem.discount_pct),
    };
    if (newItem.product_id) body.product_id = newItem.product_id;

    const res = await fetch(`/api/sales-orders/${order.id}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setSavingItem(false);
    if (!res.ok) { toast.error("Failed to add item"); return; }
    const created = await res.json();
    setItems((prev) => [...prev, created]);
    setOrder((prev) => ({ ...prev, subtotal, total }));
    setNewItem({ description: "", qty: "1", unit_price: "", discount_pct: "0", product_id: "" });
    setAddOpen(false);
    toast.success("Line item added");
    router.refresh();
  }

  async function handleSaveItem(itemId: string) {
    const res = await fetch(`/api/sales-orders/${order.id}/items/${itemId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editBuf),
    });
    if (!res.ok) { toast.error("Update failed"); return; }
    const updated = await res.json();
    setItems((prev) => prev.map((i) => i.id === itemId ? { ...i, ...updated } : i));
    setEditingItem(null);
    toast.success("Updated");
    router.refresh();
  }

  async function handleDeleteItem(itemId: string) {
    if (!confirm("Remove this line item?")) return;
    const res = await fetch(`/api/sales-orders/${order.id}/items/${itemId}`, { method: "DELETE" });
    if (!res.ok) { toast.error("Delete failed"); return; }
    setItems((prev) => prev.filter((i) => i.id !== itemId));
    toast.success("Item removed");
    router.refresh();
  }

  async function handleSaveNotes() {
    await fetch(`/api/sales-orders/${order.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notes: notesVal }),
    });
    setOrder((prev) => ({ ...prev, notes: notesVal }));
    setNotesEdit(false);
    toast.success("Notes saved");
  }

  function handleProductSelect(productId: string) {
    const p = products.find((x) => x.id === productId);
    if (!p) return;
    setNewItem((prev) => ({
      ...prev,
      product_id: productId,
      description: p.name,
      unit_price: String(p.price ?? ""),
    }));
  }

  const nextStatus = NEXT_ACTION[order.status];
  const flags = (order.automation_flags ?? {}) as Record<string, unknown>;
  const statusIdx = STATUS_FLOW.indexOf(order.status);

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Header */}
      <div className="crm-shell rounded-2xl p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/dashboard/sales-orders">
              <Button variant="ghost" size="icon" className="rounded-xl h-9 w-9">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="crm-title text-2xl font-semibold text-slate-900">{order.so_number}</h1>
                <Badge className={`text-xs ${STATUS_COLORS[order.status] ?? ""}`}>
                  {order.status.charAt(0).toUpperCase() + order.status.slice(1)}
                </Badge>
                {Boolean(flags.accounting_payment_created) && (
                  <span className="text-[10px] bg-emerald-50 text-emerald-700 rounded px-2 py-0.5">AR ✓</span>
                )}
                {Boolean(flags.tax_invoice_created) && (
                  <span className="text-[10px] bg-blue-50 text-blue-700 rounded px-2 py-0.5">Tax ✓</span>
                )}
              </div>
              <p className="text-sm text-slate-500 mt-0.5">
                {order.contacts?.name ?? "No customer"} · {order.order_date ? format(new Date(order.order_date), "dd MMM yyyy") : "—"}
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              className="rounded-xl gap-1.5"
              onClick={handlePrint}
            >
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </Button>
            {["confirmed", "processing", "shipped", "delivered", "completed"].includes(order.status) && (
              <>
                <Link href={`/dashboard/service-planning/new?so_id=${order.id}`}>
                  <Button variant="outline" size="sm" className="rounded-xl gap-1.5">
                    <CalendarClock className="h-3.5 w-3.5" />
                    Schedule Service
                  </Button>
                </Link>
                <Link href={`/dashboard/projects/new?so_id=${order.id}`}>
                  <Button variant="outline" size="sm" className="rounded-xl gap-1.5">
                    <FolderKanban className="h-3.5 w-3.5" />
                    Create Project
                  </Button>
                </Link>
              </>
            )}
            {nextStatus && order.status !== "cancelled" && (
              <Button
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 gap-1"
                disabled={transitioning}
                onClick={() => handleTransition(nextStatus)}
              >
                {transitioning ? "Processing…" : `→ ${nextStatus.charAt(0).toUpperCase() + nextStatus.slice(1)}`}
                <ChevronRight className="h-4 w-4" />
              </Button>
            )}
            {["draft", "confirmed", "processing", "shipped"].includes(order.status) && (
              <Button
                variant="outline"
                size="sm"
                className="rounded-xl text-red-600 hover:bg-red-50 border-red-200"
                disabled={transitioning}
                onClick={() => handleTransition("cancelled")}
              >
                Cancel Order
              </Button>
            )}
          </div>
        </div>

        {/* Status timeline */}
        <div className="mt-5 flex items-center gap-0">
          {STATUS_FLOW.map((s, idx) => {
            const isDone = statusIdx > idx;
            const isCurrent = statusIdx === idx;
            const isLast = idx === STATUS_FLOW.length - 1;
            return (
              <div key={s} className="flex items-center flex-1">
                <div className="flex flex-col items-center">
                  <div className={cn(
                    "h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold border-2",
                    isDone ? "bg-indigo-600 border-indigo-600 text-white" :
                    isCurrent ? "bg-white border-indigo-600 text-indigo-600" :
                    "bg-white border-slate-300 text-slate-400"
                  )}>
                    {isDone ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                  </div>
                  <span className={cn("text-[10px] mt-1 font-medium capitalize",
                    isCurrent ? "text-indigo-600" : isDone ? "text-slate-500" : "text-slate-400"
                  )}>{s}</span>
                </div>
                {!isLast && (
                  <div className={cn("flex-1 h-0.5 mb-4 mx-1", isDone ? "bg-indigo-600" : "bg-slate-200")} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main: Line Items */}
        <div className="lg:col-span-2 space-y-4">
          <Card className="border-slate-200/80 rounded-2xl overflow-hidden">
            <CardHeader className="pb-3 px-5">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  <Package className="h-4 w-4 text-indigo-600" />
                  Line Items
                </CardTitle>
                {order.status === "draft" && (
                  <Button
                    size="sm"
                    className="rounded-xl bg-indigo-600 hover:bg-indigo-700 h-8 gap-1"
                    onClick={() => setAddOpen((p) => !p)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Item
                  </Button>
                )}
              </div>
            </CardHeader>

            {/* Add item form */}
            {addOpen && (
              <div className="mx-5 mb-4 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
                <form onSubmit={handleAddItem} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs mb-1 block">Product (optional)</Label>
                      <select
                        className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                        value={newItem.product_id}
                        onChange={(e) => handleProductSelect(e.target.value)}
                      >
                        <option value="">— Select product —</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>{p.name} {p.sku ? `(${p.sku})` : ""}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label className="text-xs mb-1 block">Description *</Label>
                      <Input
                        value={newItem.description}
                        onChange={(e) => setNewItem((p) => ({ ...p, description: e.target.value }))}
                        placeholder="Item description"
                        className="h-9 rounded-lg"
                        required
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    <div>
                      <Label className="text-xs mb-1 block">Qty</Label>
                      <Input
                        type="number" min="0.001" step="0.001"
                        value={newItem.qty}
                        onChange={(e) => setNewItem((p) => ({ ...p, qty: e.target.value }))}
                        className="h-9 rounded-lg"
                        required
                      />
                    </div>
                    <div>
                      <Label className="text-xs mb-1 block">Unit Price *</Label>
                      <Input
                        type="number" min="0" step="0.01"
                        value={newItem.unit_price}
                        onChange={(e) => setNewItem((p) => ({ ...p, unit_price: e.target.value }))}
                        placeholder="0.00"
                        className="h-9 rounded-lg"
                        required
                      />
                    </div>
                    <div>
                      <Label className="text-xs mb-1 block">Disc %</Label>
                      <Input
                        type="number" min="0" max="100" step="0.1"
                        value={newItem.discount_pct}
                        onChange={(e) => setNewItem((p) => ({ ...p, discount_pct: e.target.value }))}
                        className="h-9 rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2 justify-end">
                    <Button type="button" variant="outline" size="sm" className="rounded-lg" onClick={() => setAddOpen(false)}>Cancel</Button>
                    <Button type="submit" size="sm" className="rounded-lg bg-indigo-600 hover:bg-indigo-700" disabled={savingItem}>
                      {savingItem ? "Adding…" : "Add Line"}
                    </Button>
                  </div>
                </form>
              </div>
            )}

            {/* Items table */}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
                  <tr>
                    <th className="px-5 py-3 text-left">Description</th>
                    <th className="px-3 py-3 text-right w-20">Qty</th>
                    <th className="px-3 py-3 text-right w-28">Unit Price</th>
                    <th className="px-3 py-3 text-right w-20">Disc %</th>
                    <th className="px-3 py-3 text-right w-28">Total</th>
                    {order.status === "draft" && <th className="px-3 py-3 w-16" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-slate-400 text-sm">
                        <Package className="h-8 w-8 mx-auto mb-2 opacity-25" />
                        No line items yet {order.status === "draft" && "— click Add Item to start"}
                      </td>
                    </tr>
                  ) : items.map((item) => {
                    const isEditing = editingItem === item.id;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-5 py-3">
                          {isEditing ? (
                            <Input
                              value={editBuf.description ?? item.description}
                              onChange={(e) => setEditBuf((p) => ({ ...p, description: e.target.value }))}
                              className="h-8 text-sm rounded-lg"
                            />
                          ) : (
                            <div>
                              <p className="font-medium text-slate-800">{item.description}</p>
                              {item.products && <p className="text-xs text-slate-400">{item.products.name}</p>}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {isEditing ? (
                            <Input
                              type="number" min="0.001" step="0.001"
                              value={editBuf.qty ?? item.qty}
                              onChange={(e) => setEditBuf((p) => ({ ...p, qty: Number(e.target.value) }))}
                              className="h-8 text-sm text-right rounded-lg w-20"
                            />
                          ) : <span className="text-slate-700">{Number(item.qty).toLocaleString()}</span>}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {isEditing ? (
                            <Input
                              type="number" min="0" step="0.01"
                              value={editBuf.unit_price ?? item.unit_price}
                              onChange={(e) => setEditBuf((p) => ({ ...p, unit_price: Number(e.target.value) }))}
                              className="h-8 text-sm text-right rounded-lg w-24"
                            />
                          ) : <span className="text-slate-700">{Number(item.unit_price).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {isEditing ? (
                            <Input
                              type="number" min="0" max="100" step="0.1"
                              value={editBuf.discount_pct ?? item.discount_pct}
                              onChange={(e) => setEditBuf((p) => ({ ...p, discount_pct: Number(e.target.value) }))}
                              className="h-8 text-sm text-right rounded-lg w-16"
                            />
                          ) : (
                            <span className={Number(item.discount_pct) > 0 ? "text-amber-600" : "text-slate-400"}>
                              {Number(item.discount_pct) > 0 ? `${item.discount_pct}%` : "—"}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-semibold text-slate-800">
                          {Number(item.total).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        {order.status === "draft" && (
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-1">
                              {isEditing ? (
                                <>
                                  <Button size="icon" variant="ghost" className="h-7 w-7 text-green-600 hover:bg-green-50 rounded-lg"
                                    onClick={() => handleSaveItem(item.id)}>
                                    <Check className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button size="icon" variant="ghost" className="h-7 w-7 text-slate-400 hover:bg-slate-100 rounded-lg"
                                    onClick={() => setEditingItem(null)}>
                                    <X className="h-3.5 w-3.5" />
                                  </Button>
                                </>
                              ) : (
                                <>
                                  <Button size="icon" variant="ghost" className="h-7 w-7 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg"
                                    onClick={() => { setEditingItem(item.id); setEditBuf({}); }}>
                                    <Edit2 className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button size="icon" variant="ghost" className="h-7 w-7 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                                    onClick={() => handleDeleteItem(item.id)}>
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Totals */}
            {items.length > 0 && (
              <div className="border-t border-slate-100 px-5 py-4 bg-slate-50/50">
                <div className="ml-auto w-64 space-y-2 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span>{fmt(subtotal, order.currency)}</span>
                  </div>
                  {Number(order.discount) > 0 && (
                    <div className="flex justify-between text-amber-600">
                      <span>Discount</span>
                      <span>- {fmt(order.discount, order.currency)}</span>
                    </div>
                  )}
                  {Number(order.tax) > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Tax</span>
                      <span>{fmt(order.tax, order.currency)}</span>
                    </div>
                  )}
                  {freight > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Freight</span>
                      <span>{fmt(freight, order.currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-2 text-base">
                    <span>Total</span>
                    <span className="text-indigo-700">{fmt(total, order.currency)}</span>
                  </div>
                  {amountPaid > 0 && (
                    <div className="flex justify-between text-emerald-600">
                      <span>Amount Paid</span>
                      <span>- {fmt(amountPaid, order.currency)}</span>
                    </div>
                  )}
                  {amountPaid > 0 && (
                    <div className={`flex justify-between font-semibold border-t border-slate-200 pt-2 ${balanceDue > 0 ? "text-red-600" : "text-emerald-600"}`}>
                      <span>Balance Due</span>
                      <span>{fmt(balanceDue, order.currency)}</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </Card>

          {/* Notes */}
          <Card className="border-slate-200/80 rounded-2xl">
            <CardHeader className="pb-2 px-5">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  <FileText className="h-4 w-4 text-slate-400" />
                  Notes
                </CardTitle>
                {!notesEdit && (
                  <Button size="sm" variant="ghost" className="h-7 rounded-lg text-xs"
                    onClick={() => setNotesEdit(true)}>
                    <Edit2 className="h-3 w-3 mr-1" />Edit
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="px-5 pb-5">
              {notesEdit ? (
                <div className="space-y-2">
                  <textarea
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    rows={3}
                    value={notesVal}
                    onChange={(e) => setNotesVal(e.target.value)}
                  />
                  <div className="flex gap-2 justify-end">
                    <Button size="sm" variant="outline" className="rounded-lg" onClick={() => setNotesEdit(false)}>Cancel</Button>
                    <Button size="sm" className="rounded-lg bg-indigo-600 hover:bg-indigo-700" onClick={handleSaveNotes}>Save</Button>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-600">{order.notes || <span className="text-slate-400 italic">No notes</span>}</p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right sidebar */}
        <div className="space-y-4">
          {/* Customer info */}
          <Card className="border-slate-200/80 rounded-2xl">
            <CardHeader className="pb-2 px-5">
              <CardTitle className="text-sm flex items-center gap-2">
                <User className="h-4 w-4 text-indigo-600" />
                Customer
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-5 space-y-2 text-sm">
              {order.contacts ? (
                <>
                  <p className="font-semibold text-slate-800">{order.contacts.name}</p>
                  {order.contacts.email && <p className="text-slate-500">{order.contacts.email}</p>}
                  {order.contacts.phone && <p className="text-slate-500">{order.contacts.phone}</p>}
                  <Link href={`/dashboard/contacts/${order.contacts.id}`}>
                    <Button size="sm" variant="outline" className="rounded-lg w-full mt-2 h-8 text-xs">View Profile</Button>
                  </Link>
                </>
              ) : <p className="text-slate-400 italic">No customer linked</p>}
            </CardContent>
          </Card>

          {/* Order details */}
          <Card className="border-slate-200/80 rounded-2xl">
            <CardHeader className="pb-2 px-5">
              <CardTitle className="text-sm flex items-center gap-2">
                <Calendar className="h-4 w-4 text-indigo-600" />
                Order Details
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-5 space-y-3 text-sm">
              {order.priority && order.priority !== "normal" && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Priority</span>
                  <Badge className={`text-xs ${order.priority === "urgent" ? "bg-red-100 text-red-700" : order.priority === "high" ? "bg-orange-100 text-orange-700" : "bg-slate-100 text-slate-600"}`}>
                    {order.priority}
                  </Badge>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Order Date</span>
                <span className="text-slate-800 font-medium">
                  {order.order_date ? format(new Date(order.order_date), "dd MMM yyyy") : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Delivery Date</span>
                <span className="text-slate-800 font-medium">
                  {order.delivery_date ? format(new Date(order.delivery_date), "dd MMM yyyy") : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Currency</span>
                <span className="text-slate-800 font-medium">{order.currency}</span>
              </div>
              {order.customer_po_number && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Customer PO#</span>
                  <span className="text-slate-800 font-medium text-xs">{order.customer_po_number}</span>
                </div>
              )}
              {order.reference_number && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Reference</span>
                  <span className="text-slate-800 font-medium text-xs">{order.reference_number}</span>
                </div>
              )}
              {order.salesperson && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Salesperson</span>
                  <span className="text-slate-800 font-medium text-xs">{order.salesperson}</span>
                </div>
              )}
              {order.payment_terms && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Payment Terms</span>
                  <span className="text-slate-800 font-medium text-xs">{order.payment_terms}</span>
                </div>
              )}
              {order.shipping_address && (
                <div>
                  <p className="text-slate-500 mb-1">Ship To</p>
                  <p className="text-slate-700 text-xs bg-slate-50 rounded-lg p-2">{order.shipping_address}</p>
                </div>
              )}
              {order.billing_address && (
                <div>
                  <p className="text-slate-500 mb-1">Bill To</p>
                  <p className="text-slate-700 text-xs bg-slate-50 rounded-lg p-2">{order.billing_address}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Shipping / Tracking */}
          <Card className="border-slate-200/80 rounded-2xl">
            <CardHeader className="pb-2 px-5">
              <CardTitle className="text-sm flex items-center gap-2">
                <Truck className="h-4 w-4 text-indigo-600" />
                <span className="flex-1">Shipping & Tracking</span>
                <button
                  onClick={() => setShowAddTracking((v) => !v)}
                  className="text-xs font-normal flex items-center gap-1 text-indigo-600 hover:text-indigo-800"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Parcel
                </button>
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-5 space-y-3">
              {/* Shipping address */}
              {order.shipping_address && (
                <div className="flex items-start gap-2 text-xs text-slate-500">
                  <MapPin className="h-3.5 w-3.5 mt-0.5 text-slate-400 flex-shrink-0" />
                  <span>{order.shipping_address}</span>
                </div>
              )}

              {/* Add Tracking Form */}
              {showAddTracking && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 space-y-2.5">
                  <div className="space-y-1">
                    <Label className="text-xs">Carrier</Label>
                    <div className="flex gap-2">
                      <select
                        className="flex-1 border border-input bg-background rounded-md px-3 py-2 text-sm"
                        value={trackingForm.carrier}
                        onChange={(e) => setTrackingForm((p) => ({ ...p, carrier: e.target.value }))}
                      >
                        <option value="">Select carrier...</option>
                        {COMMON_CARRIERS.map((c) => (
                          <option key={c.code} value={c.name}>{c.name}</option>
                        ))}
                        <option value="Other">Other</option>
                      </select>
                      {trackingForm.carrier === "Other" && (
                        <Input
                          placeholder="Carrier name"
                          className="flex-1"
                          onChange={(e) => setTrackingForm((p) => ({ ...p, carrier: e.target.value }))}
                        />
                      )}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Tracking Number</Label>
                    <Input
                      placeholder="e.g. JT1234567890MY"
                      value={trackingForm.tracking_number}
                      onChange={(e) => setTrackingForm((p) => ({ ...p, tracking_number: e.target.value }))}
                      onKeyDown={(e) => e.key === "Enter" && addTracking()}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={addTracking} disabled={savingTracking}>
                      {savingTracking ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                      <span className="ml-1">{savingTracking ? "Adding..." : "Add"}</span>
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setShowAddTracking(false)}>
                      <X className="h-3.5 w-3.5" /> Cancel
                    </Button>
                  </div>
                  <p className="text-xs text-slate-400">
                    Automatic status fetching requires a tracking API configured in{" "}
                    <Link href="/dashboard/settings/tracking" className="text-indigo-500 hover:underline">Settings → Shipping & Tracking</Link>.
                  </p>
                </div>
              )}

              {/* Tracking list */}
              {trackings.length === 0 && !showAddTracking && (
                <div className="text-center py-4 text-slate-400">
                  <Truck className="h-8 w-8 mx-auto mb-2 opacity-30" />
                  <p className="text-xs">No parcels tracked yet</p>
                  <button onClick={() => setShowAddTracking(true)} className="mt-2 text-xs text-indigo-500 hover:underline">
                    + Add tracking number
                  </button>
                </div>
              )}

              {trackings.map((t) => {
                const statusCfg = TRACKING_STATUS_CONFIG[t.current_status] ?? TRACKING_STATUS_CONFIG.unknown;
                const isExpanded = expandedTracking === t.id;
                const events = t.tracking_events ?? [];

                return (
                  <div key={t.id} className="rounded-xl border border-slate-200 overflow-hidden">
                    {/* Tracking header */}
                    <div className="flex items-center gap-2 p-3 bg-slate-50">
                      <div className={`w-2 h-2 rounded-full flex-shrink-0 ${statusCfg.dotColor}`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-xs text-slate-800">{t.carrier}</span>
                          <Badge className={`text-xs py-0 ${statusCfg.color}`}>{statusCfg.label}</Badge>
                        </div>
                        <div className="flex items-center gap-1 mt-0.5">
                          <span className="font-mono text-xs text-indigo-600">{t.tracking_number}</span>
                          <button onClick={() => copyToClipboard(t.tracking_number)} className="text-slate-300 hover:text-slate-500">
                            <Copy className="h-3 w-3" />
                          </button>
                          {t.tracking_url && (
                            <a href={t.tracking_url} target="_blank" rel="noopener noreferrer" className="text-slate-300 hover:text-indigo-500">
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => refreshTracking(t.id)}
                          disabled={refreshingId === t.id}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                          title="Refresh status"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${refreshingId === t.id ? "animate-spin" : ""}`} />
                        </button>
                        <button
                          onClick={() => setExpandedTracking(isExpanded ? null : t.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                          title={isExpanded ? "Hide timeline" : "Show timeline"}
                        >
                          <Clock className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => deleteTracking(t.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                          title="Remove tracking"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Meta info */}
                    <div className="px-3 py-2 flex items-center gap-4 text-xs text-slate-400 border-t border-slate-100">
                      {t.estimated_delivery && (
                        <span>
                          <span className="text-slate-500 font-medium">ETA:</span>{" "}
                          {format(new Date(t.estimated_delivery), "dd MMM yyyy")}
                        </span>
                      )}
                      {t.last_checked_at && (
                        <span>
                          Updated {formatDistanceToNow(new Date(t.last_checked_at), { addSuffix: true })}
                        </span>
                      )}
                    </div>

                    {/* Timeline */}
                    {isExpanded && (
                      <div className="px-3 pb-3 border-t border-slate-100">
                        {events.length === 0 ? (
                          <div className="py-4 text-center text-xs text-slate-400">
                            No tracking events yet.{" "}
                            <button onClick={() => refreshTracking(t.id)} className="text-indigo-500 hover:underline">
                              Refresh now
                            </button>
                          </div>
                        ) : (
                          <div className="mt-3 space-y-0">
                            {[...events].reverse().map((event, idx) => (
                              <div key={idx} className="flex gap-3">
                                <div className="flex flex-col items-center">
                                  <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${idx === 0 ? statusCfg.dotColor : "bg-slate-300"}`} />
                                  {idx < events.length - 1 && <div className="w-px flex-1 bg-slate-200 my-1 min-h-[16px]" />}
                                </div>
                                <div className="pb-3 min-w-0">
                                  <div className="text-xs font-medium text-slate-800">{event.description || event.status}</div>
                                  {event.location && (
                                    <div className="flex items-center gap-1 text-xs text-slate-400 mt-0.5">
                                      <MapPin className="h-3 w-3 flex-shrink-0" />
                                      <span>{event.location}</span>
                                    </div>
                                  )}
                                  <div className="text-xs text-slate-400 mt-0.5">
                                    {event.timestamp ? format(new Date(event.timestamp), "dd MMM yyyy, HH:mm") : "—"}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Payment Summary */}
          <Card className="border-slate-200/80 rounded-2xl">
            <CardHeader className="pb-2 px-5">
              <CardTitle className="text-sm flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-indigo-600" />
                Payment
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-5 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Order Total</span>
                <span className="font-medium text-slate-800">{fmt(total, order.currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount Paid</span>
                <span className="font-medium text-emerald-600">{fmt(amountPaid, order.currency)}</span>
              </div>
              <div className={`flex justify-between font-semibold border-t border-slate-100 pt-2 ${balanceDue > 0 ? "text-red-600" : "text-emerald-600"}`}>
                <span>Balance Due</span>
                <span>{fmt(balanceDue, order.currency)}</span>
              </div>
              {order.payment_terms && (
                <p className="text-xs text-slate-400 pt-1">Terms: {order.payment_terms}</p>
              )}
            </CardContent>
          </Card>

          {/* Order value */}
          <Card className="border-slate-200/80 rounded-2xl bg-gradient-to-br from-indigo-50 to-sky-50">
            <CardContent className="p-5">
              <div className="flex items-center gap-2 mb-3">
                <DollarSign className="h-4 w-4 text-indigo-600" />
                <span className="text-sm font-medium text-slate-700">Order Value</span>
              </div>
              <p className="text-2xl sm:text-3xl font-bold text-indigo-700">{fmt(total, order.currency)}</p>
              <p className="text-xs text-slate-500 mt-1">{items.length} line item{items.length !== 1 ? "s" : ""}</p>
            </CardContent>
          </Card>

          {/* Automation status */}
          <Card className="border-slate-200/80 rounded-2xl">
            <CardHeader className="pb-2 px-5">
              <CardTitle className="text-sm flex items-center gap-2">
                <Zap className="h-4 w-4 text-amber-500" />
                Automation
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Stock Reserved</span>
                {flags.stock_reserved ? <span className="text-green-600 font-medium">✓ Yes</span> : <span className="text-slate-400">Pending</span>}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">AR Payment Record</span>
                {flags.accounting_payment_created ? <span className="text-green-600 font-medium">✓ Created</span> : <span className="text-slate-400">Pending</span>}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Tax Invoice</span>
                {flags.tax_invoice_created ? <span className="text-green-600 font-medium">✓ Generated</span> : <span className="text-slate-400">Pending</span>}
              </div>
              {order.status === "draft" && (
                <div className="mt-2 flex items-center gap-1.5 text-amber-600 bg-amber-50 rounded-lg px-2 py-1.5">
                  <AlertTriangle className="h-3 w-3" />
                  <span>Confirm order to trigger automations</span>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
