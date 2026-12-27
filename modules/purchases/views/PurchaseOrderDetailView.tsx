"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  ArrowLeft, Plus, Trash2, Edit2, Check, X,
  Package, Building2, Calendar, DollarSign, Truck, AlertTriangle,
  CreditCard, Printer,
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useCompanyInfo } from "@/hooks/useCompanyInfo";
import { buildLetterheadHTML } from "@/lib/templates/letterhead";

interface POItem {
  id: string;
  description: string;
  qty: number;
  received_qty: number;
  unit_price: number;
  discount_pct: number;
  tax_rate: number;
  tax_code: string | null;
  total: number;
  inventory_items?: { id: string; name: string; sku: string | null; uom: string } | null;
}

interface Supplier {
  id: string;
  name: string;
  email: string | null;
  contact_name: string | null;
  phone: string | null;
  payment_terms: string | null;
}

interface PurchaseOrder {
  id: string;
  po_number: string;
  status: string;
  order_date: string;
  expected_date: string | null;
  subtotal: number;
  tax: number;
  total: number;
  currency: string;
  notes: string | null;
  shipping_address: string | null;
  freight_charges: number;
  approved_by: string | null;
  approved_at: string | null;
  approval_status: string;
  approved_by_name: string | null;
  approved_at_ts: string | null;
  cost_center: string | null;
  budget_code: string | null;
  amount_paid: number;
  suppliers?: Supplier | null;
  purchase_order_items?: POItem[];
}

interface Props {
  order: PurchaseOrder;
  inventoryItems: { id: string; name: string; sku: string | null; uom: string | null }[];
}

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600",
  sent: "bg-blue-100 text-blue-700",
  confirmed: "bg-indigo-100 text-indigo-700",
  partially_received: "bg-amber-100 text-amber-700",
  received: "bg-green-100 text-green-700",
  cancelled: "bg-red-100 text-red-700",
};

const STATUS_FLOW = ["draft", "sent", "confirmed", "partially_received", "received"];

const NEXT_STATUS: Record<string, string> = {
  draft: "sent",
  sent: "confirmed",
};

function fmt(n: number, currency = "USD") {
  return `${currency} ${Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function ReceiptBar({ received, total }: { received: number; total: number }) {
  const pct = total > 0 ? Math.min(100, (received / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
        <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs text-slate-500 w-20 text-right">
        {Number(received).toLocaleString()} / {Number(total).toLocaleString()}
      </span>
    </div>
  );
}

export function PurchaseOrderDetailView({ order: initialOrder, inventoryItems }: Props) {
  const router = useRouter();
  const companyInfo = useCompanyInfo();
  const [order, setOrder] = useState(initialOrder);
  const [items, setItems] = useState<POItem[]>(initialOrder.purchase_order_items ?? []);
  const [editingItem, setEditingItem] = useState<string | null>(null);
  const [editBuf, setEditBuf] = useState<Partial<POItem>>({});
  const [addOpen, setAddOpen] = useState(false);
  const [newItem, setNewItem] = useState({ description: "", qty: "1", unit_price: "", inventory_item_id: "" });
  const [savingItem, setSavingItem] = useState(false);
  const [transitioning, setTransitioning] = useState(false);

  // GRN state
  const [grnOpen, setGrnOpen] = useState(false);
  const [grnLines, setGrnLines] = useState<Record<string, string>>({});
  const [grnSaving, setGrnSaving] = useState(false);

  const subtotal = items.reduce((s, i) => s + Number(i.total), 0);
  const freight = Number(order.freight_charges ?? 0);
  const grandTotal = subtotal + freight;
  const amountPaid = Number(order.amount_paid ?? 0);
  const balanceDue = grandTotal - amountPaid;

  // Solo / OPC workflow has no PO approval gate — the founder is the approver.
  // Legacy `approval_status` values remain in the database so historical PDFs
  // and old data stay intact; the UI just stops collecting new ones.

  function handlePrint() {
    const itemRows = items.map((item) => `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0">${item.description}${item.inventory_items ? `<br><small style="color:#94a3b8">${item.inventory_items.name}</small>` : ""}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;text-align:right">${Number(item.qty).toLocaleString()}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;text-align:right">${Number(item.received_qty).toLocaleString()}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;text-align:right">${Number(item.unit_price).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:600">${fmt(Number(item.total), order.currency)}</td>
      </tr>`).join("");

    const poBody = `
      <div style="margin-bottom:16px">
        <span style="display:inline-block;padding:3px 10px;border-radius:4px;background:#e2e8f0;font-size:11px;font-weight:600;text-transform:uppercase">${order.status}</span>
        <p style="color:#64748b;margin:4px 0;font-size:12px">Date: ${order.order_date ? format(new Date(order.order_date), "dd MMM yyyy") : "—"}${order.expected_date ? ` · Expected: ${format(new Date(order.expected_date), "dd MMM yyyy")}` : ""}</p>
      </div>
      <div style="display:flex;gap:40px;margin-bottom:20px">
        <div><strong style="font-size:11px;text-transform:uppercase;color:#64748b">Supplier</strong><br>${order.suppliers?.name ?? "—"}<br>${order.suppliers?.contact_name ?? ""}<br>${order.suppliers?.email ?? ""}<br>${order.suppliers?.phone ?? ""}</div>
        ${order.shipping_address ? `<div><strong style="font-size:11px;text-transform:uppercase;color:#64748b">Ship To</strong><br>${order.shipping_address}</div>` : ""}
        ${order.cost_center || order.budget_code ? `<div><strong style="font-size:11px;text-transform:uppercase;color:#64748b">Cost Center / Budget</strong><br>${order.cost_center ?? ""}${order.budget_code ? " / " + order.budget_code : ""}</div>` : ""}
      </div>
      <table><thead><tr><th>Description</th><th style="text-align:right;width:70px">Ordered</th><th style="text-align:right;width:70px">Received</th><th style="text-align:right;width:100px">Unit Price</th><th style="text-align:right;width:100px">Total</th></tr></thead>
        <tbody>${itemRows}</tbody></table>
      <table style="width:280px;margin-left:auto;margin-top:12px">
        <tr><td style="padding:4px 12px">Subtotal</td><td style="text-align:right;padding:4px 12px">${fmt(subtotal, order.currency)}</td></tr>
        ${freight > 0 ? `<tr><td style="padding:4px 12px">Freight / Shipping</td><td style="text-align:right;padding:4px 12px">${fmt(freight, order.currency)}</td></tr>` : ""}
        ${Number(order.tax) > 0 ? `<tr><td style="padding:4px 12px">Tax</td><td style="text-align:right;padding:4px 12px">${fmt(order.tax, order.currency)}</td></tr>` : ""}
        <tr><td style="padding:4px 12px;font-size:15px;font-weight:700;border-top:2px solid #1e293b"><strong>Total</strong></td><td style="text-align:right;padding:4px 12px;font-size:15px;font-weight:700;border-top:2px solid #1e293b"><strong>${fmt(grandTotal, order.currency)}</strong></td></tr>
        ${amountPaid > 0 ? `<tr><td style="padding:4px 12px">Amount Paid</td><td style="text-align:right;padding:4px 12px;color:#059669">${fmt(amountPaid, order.currency)}</td></tr><tr><td style="padding:4px 12px"><strong>Balance Due</strong></td><td style="text-align:right;padding:4px 12px;font-weight:700;color:${balanceDue > 0 ? "#dc2626" : "#059669"}">${fmt(balanceDue, order.currency)}</td></tr>` : ""}
      </table>
      ${order.suppliers?.payment_terms ? `<p style="margin-top:16px;font-size:11px;color:#94a3b8">Payment Terms: ${order.suppliers.payment_terms}</p>` : ""}
      ${order.notes ? `<p style="margin-top:12px;font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:12px"><strong>Notes:</strong> ${order.notes}</p>` : ""}`;

    const html = buildLetterheadHTML(companyInfo, poBody, {
      title: "PURCHASE ORDER",
      subtitle: order.po_number,
    });

    const printWindow = window.open("", "_blank");
    if (printWindow) {
      printWindow.document.write(html);
      printWindow.document.close();
      printWindow.onload = () => { printWindow.print(); printWindow.close(); };
    }
  }

  const handleStatusChange = useCallback(async (toStatus: string) => {
    setTransitioning(true);
    const res = await fetch(`/api/purchases/${order.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: toStatus }),
    });
    setTransitioning(false);
    if (!res.ok) { toast.error("Update failed"); return; }
    const updated = await res.json();
    setOrder((prev) => ({ ...prev, status: updated.status }));
    toast.success(`PO → ${updated.status}`);
  }, [order.id]);

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!newItem.description.trim() || !newItem.unit_price) { toast.error("Description and price required"); return; }
    setSavingItem(true);
    const body: Record<string, unknown> = {
      description: newItem.description,
      qty: Number(newItem.qty),
      unit_price: Number(newItem.unit_price),
    };
    if (newItem.inventory_item_id) body.item_id = newItem.inventory_item_id;

    const res = await fetch(`/api/purchases/${order.id}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setSavingItem(false);
    if (!res.ok) { toast.error("Failed to add item"); return; }
    const created = await res.json();
    setItems((prev) => [...prev, created]);
    setNewItem({ description: "", qty: "1", unit_price: "", inventory_item_id: "" });
    setAddOpen(false);
    toast.success("Line item added");
    router.refresh();
  }

  async function handleSaveItem(itemId: string) {
    const res = await fetch(`/api/purchases/${order.id}/items/${itemId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editBuf),
    });
    if (!res.ok) { toast.error("Update failed"); return; }
    const updated = await res.json();
    setItems((prev) => prev.map((i) => i.id === itemId ? { ...i, ...updated } : i));
    setEditingItem(null);
    toast.success("Updated");
  }

  async function handleDeleteItem(itemId: string) {
    if (!confirm("Remove this line item?")) return;
    const res = await fetch(`/api/purchases/${order.id}/items/${itemId}`, { method: "DELETE" });
    if (!res.ok) { toast.error("Delete failed"); return; }
    setItems((prev) => prev.filter((i) => i.id !== itemId));
    toast.success("Item removed");
  }

  async function handleGRN() {
    const lines = items
      .filter((i) => grnLines[i.id] && Number(grnLines[i.id]) > 0)
      .map((i) => ({
        item_id: i.id,
        qty_received: Number(grnLines[i.id]),
        inventory_item_id: i.inventory_items?.id,
      }));

    if (lines.length === 0) { toast.error("Enter received quantities"); return; }

    setGrnSaving(true);
    const res = await fetch(`/api/purchases/${order.id}/receive`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lines }),
    });
    setGrnSaving(false);
    if (!res.ok) { toast.error("GRN failed"); return; }
    const data = await res.json();
    if (data.po) setOrder(data.po);
    if (data.po?.purchase_order_items) setItems(data.po.purchase_order_items);
    setGrnOpen(false);
    setGrnLines({});
    toast.success("Goods received — inventory updated");
    router.refresh();
  }

  function handleInventorySelect(itemId: string) {
    const inv = inventoryItems.find((i) => i.id === itemId);
    if (!inv) return;
    setNewItem((prev) => ({ ...prev, inventory_item_id: itemId, description: inv.name }));
  }

  const nextStatus = NEXT_STATUS[order.status];
  const statusIdx = STATUS_FLOW.indexOf(order.status);
  const canReceive = ["confirmed", "partially_received"].includes(order.status);
  const isDraft = order.status === "draft";

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Header */}
      <div className="crm-shell rounded-2xl p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/dashboard/purchases">
              <Button variant="ghost" size="icon" className="rounded-xl h-9 w-9">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="crm-title text-2xl font-semibold text-slate-900">{order.po_number}</h1>
                <Badge className={`text-xs ${STATUS_COLORS[order.status] ?? ""}`}>
                  {order.status.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())}
                </Badge>
              </div>
              <p className="text-sm text-slate-500 mt-0.5">
                {order.suppliers?.name ?? "No supplier"} · {order.order_date ? format(new Date(order.order_date), "dd MMM yyyy") : "—"}
              </p>
            </div>
          </div>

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
            {canReceive && (
              <Button
                className="rounded-xl bg-emerald-600 hover:bg-emerald-700 gap-1"
                onClick={() => setGrnOpen((p) => !p)}
              >
                <Truck className="h-4 w-4" />
                Receive Goods (GRN)
              </Button>
            )}
            {nextStatus && (
              <Button
                variant="outline"
                className="rounded-xl gap-1"
                disabled={transitioning}
                onClick={() => handleStatusChange(nextStatus)}
              >
                {transitioning ? "…" : `Mark as ${nextStatus.charAt(0).toUpperCase() + nextStatus.slice(1)}`}
              </Button>
            )}
            {["draft", "sent", "confirmed"].includes(order.status) && (
              <Button
                variant="outline"
                size="sm"
                className="rounded-xl text-red-600 hover:bg-red-50 border-red-200"
                disabled={transitioning}
                onClick={() => handleStatusChange("cancelled")}
              >
                Cancel
              </Button>
            )}
          </div>
        </div>

        {/* Status timeline */}
        <div className="mt-5 flex items-center">
          {STATUS_FLOW.map((s, idx) => {
            const isDone = statusIdx > idx;
            const isCurrent = statusIdx === idx;
            const isLast = idx === STATUS_FLOW.length - 1;
            return (
              <div key={s} className="flex items-center flex-1">
                <div className="flex flex-col items-center">
                  <div className={cn(
                    "h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold border-2",
                    isDone ? "bg-emerald-600 border-emerald-600 text-white" :
                    isCurrent ? "bg-white border-emerald-600 text-emerald-600" :
                    "bg-white border-slate-300 text-slate-400"
                  )}>
                    {isDone ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                  </div>
                  <span className={cn("text-[10px] mt-1 font-medium capitalize text-center leading-none",
                    isCurrent ? "text-emerald-600" : isDone ? "text-slate-500" : "text-slate-400"
                  )}>{s.replace("_", " ")}</span>
                </div>
                {!isLast && (
                  <div className={cn("flex-1 h-0.5 mb-4 mx-1", isDone ? "bg-emerald-600" : "bg-slate-200")} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* GRN Panel */}
      {grnOpen && (
        <Card className="border-emerald-200 bg-emerald-50/40 rounded-2xl">
          <CardHeader className="pb-3 px-5">
            <CardTitle className="text-base flex items-center gap-2 text-emerald-800">
              <Truck className="h-4 w-4" />
              Goods Receipt Note — Enter Received Quantities
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-5 space-y-3">
            {items.map((item) => {
              const remaining = Number(item.qty) - Number(item.received_qty);
              return (
                <div key={item.id} className="flex items-center gap-4 py-2 border-b border-emerald-100 last:border-0">
                  <div className="flex-1">
                    <p className="text-sm font-medium text-slate-800">{item.description}</p>
                    {item.inventory_items && (
                      <p className="text-xs text-slate-500">{item.inventory_items.name} · {item.inventory_items.uom}</p>
                    )}
                    <ReceiptBar received={Number(item.received_qty)} total={Number(item.qty)} />
                  </div>
                  <div className="text-xs text-slate-500 text-right w-24">
                    <p>Ordered: {Number(item.qty).toLocaleString()}</p>
                    <p className="text-amber-600">Remaining: {remaining.toLocaleString()}</p>
                  </div>
                  <div className="w-28">
                    <Input
                      type="number"
                      min="0"
                      max={remaining}
                      step="0.001"
                      placeholder="Qty"
                      value={grnLines[item.id] ?? ""}
                      onChange={(e) => setGrnLines((p) => ({ ...p, [item.id]: e.target.value }))}
                      className="h-9 text-sm rounded-lg text-right"
                      disabled={remaining <= 0}
                    />
                  </div>
                </div>
              );
            })}
            <div className="flex gap-2 justify-end pt-2">
              <Button variant="outline" size="sm" className="rounded-lg" onClick={() => { setGrnOpen(false); setGrnLines({}); }}>Cancel</Button>
              <Button size="sm" className="rounded-lg bg-emerald-600 hover:bg-emerald-700" disabled={grnSaving} onClick={handleGRN}>
                {grnSaving ? "Processing…" : "Confirm Receipt"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main: Line Items */}
        <div className="lg:col-span-2">
          <Card className="border-slate-200/80 rounded-2xl overflow-hidden">
            <CardHeader className="pb-3 px-5">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  <Package className="h-4 w-4 text-emerald-600" />
                  Line Items
                </CardTitle>
                {isDraft && (
                  <Button size="sm" className="rounded-xl bg-emerald-600 hover:bg-emerald-700 h-8 gap-1"
                    onClick={() => setAddOpen((p) => !p)}>
                    <Plus className="h-3.5 w-3.5" />
                    Add Item
                  </Button>
                )}
              </div>
            </CardHeader>

            {addOpen && (
              <div className="mx-5 mb-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                <form onSubmit={handleAddItem} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs mb-1 block">Inventory Item (optional)</Label>
                      <select
                        className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                        value={newItem.inventory_item_id}
                        onChange={(e) => handleInventorySelect(e.target.value)}
                      >
                        <option value="">— Select item —</option>
                        {inventoryItems.map((i) => (
                          <option key={i.id} value={i.id}>{i.name} {i.sku ? `(${i.sku})` : ""}</option>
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs mb-1 block">Qty</Label>
                      <Input type="number" min="0.001" step="0.001" value={newItem.qty}
                        onChange={(e) => setNewItem((p) => ({ ...p, qty: e.target.value }))}
                        className="h-9 rounded-lg" required />
                    </div>
                    <div>
                      <Label className="text-xs mb-1 block">Unit Price *</Label>
                      <Input type="number" min="0" step="0.01" value={newItem.unit_price} placeholder="0.00"
                        onChange={(e) => setNewItem((p) => ({ ...p, unit_price: e.target.value }))}
                        className="h-9 rounded-lg" required />
                    </div>
                  </div>
                  <div className="flex gap-2 justify-end">
                    <Button type="button" variant="outline" size="sm" className="rounded-lg" onClick={() => setAddOpen(false)}>Cancel</Button>
                    <Button type="submit" size="sm" className="rounded-lg bg-emerald-600 hover:bg-emerald-700" disabled={savingItem}>
                      {savingItem ? "Adding…" : "Add Line"}
                    </Button>
                  </div>
                </form>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
                  <tr>
                    <th className="px-5 py-3 text-left">Description</th>
                    <th className="px-3 py-3 text-right w-24">Ordered</th>
                    <th className="px-3 py-3 text-right w-28">Unit Price</th>
                    <th className="px-3 py-3 text-right w-28">Total</th>
                    <th className="px-3 py-3 text-left w-40">Receipt Status</th>
                    {isDraft && <th className="px-3 py-3 w-16" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-slate-400 text-sm">
                        <Package className="h-8 w-8 mx-auto mb-2 opacity-25" />
                        No line items yet {isDraft && "— click Add Item to start"}
                      </td>
                    </tr>
                  ) : items.map((item) => {
                    const isEditing = editingItem === item.id;
                    const received = Number(item.received_qty);
                    const ordered = Number(item.qty);
                    const allReceived = received >= ordered;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-5 py-3">
                          {isEditing ? (
                            <Input value={editBuf.description ?? item.description}
                              onChange={(e) => setEditBuf((p) => ({ ...p, description: e.target.value }))}
                              className="h-8 text-sm rounded-lg" />
                          ) : (
                            <div>
                              <p className="font-medium text-slate-800">{item.description}</p>
                              {item.inventory_items && <p className="text-xs text-slate-400">{item.inventory_items.name}</p>}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {isEditing ? (
                            <Input type="number" min="0.001" step="0.001" value={editBuf.qty ?? item.qty}
                              onChange={(e) => setEditBuf((p) => ({ ...p, qty: Number(e.target.value) }))}
                              className="h-8 text-sm text-right rounded-lg w-20" />
                          ) : <span className="text-slate-700">{ordered.toLocaleString()}</span>}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {isEditing ? (
                            <Input type="number" min="0" step="0.01" value={editBuf.unit_price ?? item.unit_price}
                              onChange={(e) => setEditBuf((p) => ({ ...p, unit_price: Number(e.target.value) }))}
                              className="h-8 text-sm text-right rounded-lg w-24" />
                          ) : <span className="text-slate-700">{Number(item.unit_price).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>}
                        </td>
                        <td className="px-3 py-3 text-right font-semibold text-slate-800">
                          {Number(item.total).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-3 py-3">
                          <div className="space-y-1">
                            <ReceiptBar received={received} total={ordered} />
                            {allReceived ? (
                              <span className="text-[10px] text-green-600 font-medium">Fully Received</span>
                            ) : received > 0 ? (
                              <span className="text-[10px] text-amber-600">Partial</span>
                            ) : (
                              <span className="text-[10px] text-slate-400">Pending</span>
                            )}
                          </div>
                        </td>
                        {isDraft && (
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-1">
                              {isEditing ? (
                                <>
                                  <Button size="icon" variant="ghost" className="h-7 w-7 text-green-600 hover:bg-green-50 rounded-lg"
                                    onClick={() => handleSaveItem(item.id)}>
                                    <Check className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button size="icon" variant="ghost" className="h-7 w-7 text-slate-400 rounded-lg"
                                    onClick={() => setEditingItem(null)}>
                                    <X className="h-3.5 w-3.5" />
                                  </Button>
                                </>
                              ) : (
                                <>
                                  <Button size="icon" variant="ghost" className="h-7 w-7 text-slate-400 hover:text-indigo-600 rounded-lg"
                                    onClick={() => { setEditingItem(item.id); setEditBuf({}); }}>
                                    <Edit2 className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button size="icon" variant="ghost" className="h-7 w-7 text-slate-400 hover:text-red-600 rounded-lg"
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

            {items.length > 0 && (
              <div className="border-t border-slate-100 px-5 py-4 bg-slate-50/50">
                <div className="ml-auto w-72 space-y-2 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span>{fmt(subtotal, order.currency)}</span>
                  </div>
                  {Number(order.freight_charges) > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Freight / Shipping</span>
                      <span>{fmt(order.freight_charges, order.currency)}</span>
                    </div>
                  )}
                  {Number(order.tax) > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Tax</span>
                      <span>{fmt(order.tax, order.currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-2 text-base">
                    <span>Total</span>
                    <span className="text-emerald-700">{fmt(subtotal + Number(order.freight_charges ?? 0) + Number(order.tax), order.currency)}</span>
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>

        {/* Right sidebar */}
        <div className="space-y-4">
          {/* Supplier */}
          <Card className="border-slate-200/80 rounded-2xl">
            <CardHeader className="pb-2 px-5">
              <CardTitle className="text-sm flex items-center gap-2">
                <Building2 className="h-4 w-4 text-emerald-600" />
                Supplier
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-5 space-y-2 text-sm">
              {order.suppliers ? (
                <>
                  <p className="font-semibold text-slate-800">{order.suppliers.name}</p>
                  {order.suppliers.contact_name && <p className="text-slate-500">{order.suppliers.contact_name}</p>}
                  {order.suppliers.email && <p className="text-slate-500">{order.suppliers.email}</p>}
                  {order.suppliers.phone && <p className="text-slate-500">{order.suppliers.phone}</p>}
                  {order.suppliers.payment_terms && (
                    <p className="text-xs bg-slate-50 rounded-lg p-2 text-slate-600">Terms: {order.suppliers.payment_terms}</p>
                  )}
                </>
              ) : <p className="text-slate-400 italic">No supplier linked</p>}
            </CardContent>
          </Card>

          {/* Order details */}
          <Card className="border-slate-200/80 rounded-2xl">
            <CardHeader className="pb-2 px-5">
              <CardTitle className="text-sm flex items-center gap-2">
                <Calendar className="h-4 w-4 text-emerald-600" />
                PO Details
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-5 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Order Date</span>
                <span className="text-slate-800 font-medium">
                  {order.order_date ? format(new Date(order.order_date), "dd MMM yyyy") : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Expected</span>
                <span className={cn("font-medium", !order.expected_date ? "text-slate-400" :
                  new Date(order.expected_date) < new Date() && order.status !== "received" ? "text-red-600" : "text-slate-800")}>
                  {order.expected_date ? format(new Date(order.expected_date), "dd MMM yyyy") : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Currency</span>
                <span className="text-slate-800 font-medium">{order.currency}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Approval</span>
                {order.approved_at ? (
                  <span className="text-green-600 font-medium text-xs">✓ Approved {format(new Date(order.approved_at), "dd MMM")}</span>
                ) : (
                  <span className="text-amber-600 text-xs">Pending</span>
                )}
              </div>
              {order.cost_center && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Cost Center</span>
                  <span className="text-slate-800 font-medium text-xs">{order.cost_center}</span>
                </div>
              )}
              {order.budget_code && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Budget Code</span>
                  <span className="text-slate-800 font-medium text-xs">{order.budget_code}</span>
                </div>
              )}
              {order.shipping_address && (
                <div>
                  <p className="text-slate-500 mb-1">Ship To</p>
                  <p className="text-slate-700 text-xs bg-slate-50 rounded-lg p-2">{order.shipping_address}</p>
                </div>
              )}
              {order.notes && (
                <div>
                  <p className="text-slate-500 mb-1">Notes</p>
                  <p className="text-slate-700 text-xs bg-slate-50 rounded-lg p-2">{order.notes}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Payment Summary */}
          <Card className="border-slate-200/80 rounded-2xl">
            <CardHeader className="pb-2 px-5">
              <CardTitle className="text-sm flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-emerald-600" />
                Payment
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-5 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">PO Total</span>
                <span className="font-medium text-slate-800">{fmt(grandTotal, order.currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount Paid</span>
                <span className="font-medium text-emerald-600">{fmt(amountPaid, order.currency)}</span>
              </div>
              <div className={`flex justify-between font-semibold border-t border-slate-100 pt-2 ${balanceDue > 0 ? "text-red-600" : "text-emerald-600"}`}>
                <span>Balance Due</span>
                <span>{fmt(balanceDue, order.currency)}</span>
              </div>
              {order.suppliers?.payment_terms && (
                <p className="text-xs text-slate-400 pt-1">Terms: {order.suppliers.payment_terms}</p>
              )}
            </CardContent>
          </Card>

          {/* PO value */}
          <Card className="border-slate-200/80 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50">
            <CardContent className="p-5">
              <div className="flex items-center gap-2 mb-3">
                <DollarSign className="h-4 w-4 text-emerald-600" />
                <span className="text-sm font-medium text-slate-700">PO Value</span>
              </div>
              <p className="text-2xl sm:text-3xl font-bold text-emerald-700">{fmt(subtotal, order.currency)}</p>
              <p className="text-xs text-slate-500 mt-1">{items.length} line item{items.length !== 1 ? "s" : ""}</p>
            </CardContent>
          </Card>

          {/* Receipt summary */}
          {items.length > 0 && (
            <Card className="border-slate-200/80 rounded-2xl">
              <CardHeader className="pb-2 px-5">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Truck className="h-4 w-4 text-emerald-600" />
                  Receipt Summary
                </CardTitle>
              </CardHeader>
              <CardContent className="px-5 pb-5 space-y-2 text-xs">
                {items.map((item) => (
                  <div key={item.id} className="space-y-1">
                    <p className="text-slate-600 truncate">{item.description}</p>
                    <ReceiptBar received={Number(item.received_qty)} total={Number(item.qty)} />
                  </div>
                ))}
                {canReceive && (
                  <div className="mt-3 flex items-center gap-1.5 text-emerald-700 bg-emerald-50 rounded-lg px-2 py-1.5">
                    <AlertTriangle className="h-3 w-3" />
                    Click &quot;Receive Goods&quot; to log GRN
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
