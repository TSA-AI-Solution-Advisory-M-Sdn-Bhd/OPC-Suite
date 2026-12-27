"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, Plus, FileText, ChevronRight, X, ExternalLink } from "lucide-react";
import { orderAmount } from "@/lib/accounting/payments";
import { toast } from "sonner";
import { format } from "date-fns";
import { CsvToolbar } from "@/components/ui/CsvToolbar";
import { useCurrency } from "@/hooks/useCurrency";
import { ALL_CURRENCIES } from "@/lib/constants/countries";

interface Contact {
  id: string;
  name: string;
  email: string | null;
}

interface SalesOrder {
  id: string;
  so_number: string;
  status: string;
  order_date: string;
  delivery_date: string | null;
  subtotal?: number | null;
  tax?: number | null;
  total: number;
  currency: string;
  notes: string | null;
  priority: string | null;
  amount_paid: number;
  freight_charges?: number | null;
  contacts?: Contact | null;
  automation_flags?: Record<string, unknown> | null;
}

interface Props {
  initialOrders: SalesOrder[];
  contacts: Contact[];
}

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600",
  confirmed: "bg-blue-100 text-blue-700",
  processing: "bg-indigo-100 text-indigo-700",
  shipped: "bg-yellow-100 text-yellow-700",
  delivered: "bg-green-100 text-green-700",
  cancelled: "bg-red-100 text-red-700",
};

// Maps current status → next logical status label
const NEXT_ACTION: Record<string, { to: string; label: string; variant?: "outline" | "destructive" }> = {
  draft: { to: "confirmed", label: "Confirm" },
  confirmed: { to: "processing", label: "Process" },
  processing: { to: "shipped", label: "Ship" },
  shipped: { to: "delivered", label: "Delivered" },
};

export function SalesOrderListView({ initialOrders, contacts }: Props) {
  const router = useRouter();
  const [orders, setOrders] = useState(initialOrders);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const defaultCurrency = useCurrency();
  const [newSO, setNewSO] = useState({
    so_number: "",
    contact_id: "",
    delivery_date: "",
    notes: "",
    currency: defaultCurrency,
  });
  // Sync once the async hook resolves the user's home currency
  useEffect(() => {
    setNewSO((p) => (p.currency === defaultCurrency ? p : { ...p, currency: defaultCurrency }));
  }, [defaultCurrency]);
  const [saving, setSaving] = useState(false);
  // Track which row is transitioning
  const [transitioning, setTransitioning] = useState<string | null>(null);

  const filtered = orders.filter((o) => {
    const matchSearch =
      o.so_number.toLowerCase().includes(search.toLowerCase()) ||
      o.contacts?.name.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter ? o.status === statusFilter : true;
    return matchSearch && matchStatus;
  });

  const openTotal = orders
    .filter((o) => ["confirmed", "processing", "shipped"].includes(o.status))
    .reduce((s, o) => s + Number(o.total), 0);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newSO.so_number.trim()) { toast.error("SO number is required"); return; }
    setSaving(true);
    const res = await fetch("/api/sales-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newSO),
    });
    setSaving(false);
    if (!res.ok) { toast.error("Failed to create sales order"); return; }
    const created = await res.json();
    setOrders((prev) => [created, ...prev]);
    setNewSO({ so_number: "", contact_id: "", delivery_date: "", notes: "", currency: defaultCurrency });
    setAddOpen(false);
    toast.success("Sales order created");
  }

  // Use /transition endpoint — triggers stock, accounting, tax automation
  async function handleTransition(id: string, toStatus: string) {
    setTransitioning(id + toStatus);
    const res = await fetch(`/api/sales-orders/${id}/transition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to_status: toStatus }),
    });
    setTransitioning(null);

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error ?? "Transition failed");
      return;
    }

    const updated = await res.json();
    setOrders((prev) => prev.map((o) => o.id === id ? { ...o, status: updated.status, automation_flags: updated.automation_flags, amount_paid: updated.amount_paid } : o));

    const messages: Record<string, string> = {
      confirmed: "Order confirmed — stock reserved, confirmation email sent",
      processing: "Order moved to processing",
      shipped: "Order shipped — stock deducted",
      delivered: "Order delivered — payment record created, tax invoice generated",
      cancelled: "Order cancelled — reserved stock released",
    };
    toast.success(messages[toStatus] ?? `Status → ${toStatus}`);
  }

  return (
    <div className="space-y-4">
      {/* Pipeline value banner */}
      <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 px-4 py-3 text-sm text-indigo-700 font-medium">
        Open pipeline:{" "}
        <span className="font-bold">
          {openTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
        </span>
      </div>

      {/* Filter bar */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search SO number or customer…"
            className="pl-9 rounded-xl"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="h-10 rounded-xl border border-input bg-background px-3 text-sm"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Statuses</option>
          {Object.keys(STATUS_COLORS).map((s) => (
            <option key={s} value={s}>
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </option>
          ))}
        </select>
        <div className="ml-auto flex items-center gap-2">
          <CsvToolbar
            exportFilename="sales-orders.csv"
            onExport={async () => orders.map((o) => ({
              so_number: o.so_number,
              customer: o.contacts?.name ?? "",
              order_date: o.order_date,
              delivery_date: o.delivery_date ?? "",
              subtotal: o.subtotal ?? "",
              tax: o.tax ?? "",
              total: o.total,
              currency: o.currency,
              status: o.status,
              priority: o.priority ?? "normal",
              amount_paid: o.amount_paid ?? 0,
              freight_charges: o.freight_charges ?? 0,
              balance_due: orderAmount(o) - Number(o.amount_paid ?? 0),
            }))}
          />
          <Button
            size="sm"
            className="rounded-xl bg-indigo-600 hover:bg-indigo-700"
            onClick={() => setAddOpen((p) => !p)}
          >
            <Plus className="h-4 w-4 mr-1" />
            New Order
          </Button>
        </div>
      </div>

      {/* Quick create form */}
      {addOpen && (
        <Card className="border-indigo-200 bg-indigo-50/40">
          <CardContent className="p-4">
            <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <Input
                placeholder="SO Number *"
                value={newSO.so_number}
                onChange={(e) => setNewSO((p) => ({ ...p, so_number: e.target.value }))}
                className="rounded-xl"
              />
              <select
                className="h-10 rounded-xl border border-input bg-background px-3 text-sm"
                value={newSO.contact_id}
                onChange={(e) => setNewSO((p) => ({ ...p, contact_id: e.target.value }))}
              >
                <option value="">Select Customer</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <Input
                type="date"
                value={newSO.delivery_date}
                onChange={(e) => setNewSO((p) => ({ ...p, delivery_date: e.target.value }))}
                className="rounded-xl"
              />
              <Input
                placeholder="Notes"
                value={newSO.notes}
                onChange={(e) => setNewSO((p) => ({ ...p, notes: e.target.value }))}
                className="rounded-xl"
              />
              {/* Currency picker — defaults to user's home currency. We snapshot FX at
                  the API layer so reports stay accurate even if user changes home later. */}
              <select
                className="h-10 rounded-xl border border-input bg-background px-3 text-sm"
                value={newSO.currency}
                onChange={(e) => setNewSO((p) => ({ ...p, currency: e.target.value }))}
                title="Document currency"
              >
                {ALL_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
                ))}
              </select>
              <div className="col-span-2 md:col-span-4 flex gap-2 justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-xl"
                  onClick={() => setAddOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="rounded-xl bg-indigo-600 hover:bg-indigo-700"
                  disabled={saving}
                >
                  {saving ? "Saving…" : "Create Order"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Table */}
      <Card className="border-slate-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3 text-left">SO Number</th>
                <th className="px-4 py-3 text-left">Customer</th>
                <th className="px-4 py-3 text-left">Order Date</th>
                <th className="px-4 py-3 text-left">Delivery Date</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Balance Due</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-left">Automation</th>
                <th className="px-4 py-3 text-left">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                    <FileText className="h-10 w-10 mx-auto mb-2 opacity-30" />
                    No sales orders found
                  </td>
                </tr>
              ) : (
                filtered.map((so) => {
                  const nextAction = NEXT_ACTION[so.status];
                  const flags = (so.automation_flags ?? {}) as Record<string, unknown>;
                  const isTransitioning = transitioning?.startsWith(so.id);
                  const amount = orderAmount(so);
                  const balanceDue = amount - Number(so.amount_paid ?? 0);
                  const isOverdue =
                    so.delivery_date &&
                    new Date(so.delivery_date) < new Date() &&
                    !["delivered", "cancelled"].includes(so.status);

                  return (
                    <tr
                      key={so.id}
                      className={`hover:bg-slate-50 transition-colors cursor-pointer ${isOverdue ? "bg-red-50/30" : ""}`}
                      onClick={() => router.push(`/dashboard/sales-orders/${so.id}`)}
                    >
                      <td className="px-4 py-3 font-medium text-indigo-700 hover:underline">
                        <div className="flex items-center gap-1.5">
                          {so.so_number} <ExternalLink className="h-3 w-3 opacity-40" />
                          {so.priority === "urgent" && <span className="text-[10px] bg-red-100 text-red-600 rounded px-1">URGENT</span>}
                          {so.priority === "high" && <span className="text-[10px] bg-orange-100 text-orange-600 rounded px-1">HIGH</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{so.contacts?.name ?? "—"}</td>
                      <td className="px-4 py-3 text-slate-500 text-xs">
                        {so.order_date ? format(new Date(so.order_date), "MMM d, yyyy") : "—"}
                      </td>
                      <td className={`px-4 py-3 text-xs ${isOverdue ? "text-red-600 font-semibold" : "text-slate-500"}`}>
                        {so.delivery_date
                          ? format(new Date(so.delivery_date), "MMM d, yyyy")
                          : "—"}
                        {isOverdue && " ⚠"}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-800">
                        {so.currency} {amount.toLocaleString()}
                      </td>
                      <td className={`px-4 py-3 text-right font-semibold text-xs ${balanceDue > 0 ? "text-red-600" : "text-emerald-600"}`}>
                        {balanceDue > 0 ? `${so.currency} ${balanceDue.toLocaleString()}` : "Paid ✓"}
                      </td>
                      <td className="px-4 py-3">
                        <Badge className={`text-xs ${STATUS_COLORS[so.status] ?? ""}`}>
                          {so.status.charAt(0).toUpperCase() + so.status.slice(1)}
                        </Badge>
                      </td>
                      {/* Automation flags column */}
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {Boolean(flags.accounting_payment_created) && (
                            <span className="text-[10px] bg-emerald-50 text-emerald-700 rounded px-1.5 py-0.5">AR✓</span>
                          )}
                          {Boolean(flags.tax_invoice_created) && (
                            <span className="text-[10px] bg-blue-50 text-blue-700 rounded px-1.5 py-0.5">Tax✓</span>
                          )}
                          {!flags.accounting_payment_created && !flags.tax_invoice_created && (
                            <span className="text-[10px] text-slate-300">—</span>
                          )}
                        </div>
                      </td>
                      {/* Actions */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          {nextAction && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="rounded-lg text-xs h-7 gap-1"
                              disabled={isTransitioning}
                              onClick={(e) => { e.stopPropagation(); handleTransition(so.id, nextAction.to); }}
                            >
                              {isTransitioning && transitioning === so.id + nextAction.to
                                ? "…"
                                : nextAction.label}
                              <ChevronRight className="h-3 w-3" />
                            </Button>
                          )}
                          {/* Cancel button for active orders */}
                          {["draft", "confirmed", "processing", "shipped"].includes(so.status) && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="rounded-lg text-xs h-7 text-red-500 hover:text-red-700 hover:bg-red-50"
                              disabled={isTransitioning}
                              onClick={(e) => { e.stopPropagation(); handleTransition(so.id, "cancelled"); }}
                            >
                              <X className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Legend */}
      <p className="text-xs text-slate-400">
        Status transitions automatically trigger: stock reservation/deduction, AR payment record, and tax invoice generation.
      </p>
    </div>
  );
}
