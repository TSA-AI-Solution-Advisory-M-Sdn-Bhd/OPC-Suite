"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, Plus, ShoppingCart, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { CsvToolbar } from "@/components/ui/CsvToolbar";
import { useCurrency } from "@/hooks/useCurrency";
import { ALL_CURRENCIES } from "@/lib/constants/countries";

interface Supplier {
  id: string;
  name: string;
  code: string | null;
}

// Solo / OPC: the PO approval step has been removed from the UI. The schema
// still carries the column for legacy data but the list view no longer renders
// it. See `PurchaseOrderDetailView` for the same simplification.
interface PurchaseOrder {
  id: string;
  po_number: string;
  status: string;
  order_date: string;
  expected_date: string | null;
  total: number;
  currency: string;
  notes: string | null;
  suppliers?: Supplier | null;
}

interface Props {
  initialOrders: PurchaseOrder[];
  suppliers: Supplier[];
}

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600",
  sent: "bg-blue-100 text-blue-700",
  confirmed: "bg-indigo-100 text-indigo-700",
  partially_received: "bg-yellow-100 text-yellow-700",
  received: "bg-green-100 text-green-700",
  cancelled: "bg-red-100 text-red-700",
};

export function PurchaseOrderListView({ initialOrders, suppliers }: Props) {
  const router = useRouter();
  const [orders, setOrders] = useState(initialOrders);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const defaultCurrency = useCurrency();
  const [newPO, setNewPO] = useState({
    po_number: "",
    supplier_id: "",
    expected_date: "",
    notes: "",
    currency: defaultCurrency,
  });
  useEffect(() => {
    setNewPO((p) => (p.currency === defaultCurrency ? p : { ...p, currency: defaultCurrency }));
  }, [defaultCurrency]);
  const [saving, setSaving] = useState(false);

  const filtered = orders.filter((o) => {
    const matchSearch = o.po_number.toLowerCase().includes(search.toLowerCase()) ||
      o.suppliers?.name.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter ? o.status === statusFilter : true;
    return matchSearch && matchStatus;
  });

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newPO.po_number.trim()) { toast.error("PO number is required"); return; }
    setSaving(true);
    const res = await fetch("/api/purchases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newPO),
    });
    setSaving(false);
    if (!res.ok) { toast.error("Failed to create purchase order"); return; }
    const created = await res.json();
    setOrders((prev) => [created, ...prev]);
    setNewPO({ po_number: "", supplier_id: "", expected_date: "", notes: "", currency: defaultCurrency });
    setAddOpen(false);
    toast.success("Purchase order created");
  }

  async function handleStatusChange(id: string, status: string) {
    const res = await fetch(`/api/purchases/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) { toast.error("Update failed"); return; }
    setOrders((prev) => prev.map((o) => o.id === id ? { ...o, status } : o));
    toast.success("Status updated");
  }

  return (
    <div className="space-y-4">
      {/* Filter bar */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search PO number or supplier…"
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
            <option key={s} value={s}>{s.replace("_", " ")}</option>
          ))}
        </select>
        <div className="ml-auto flex items-center gap-2">
          <CsvToolbar
            exportFilename="purchase-orders.csv"
            onExport={async () => orders.map((o) => ({
              po_number: o.po_number,
              supplier: o.suppliers?.name ?? "",
              order_date: o.order_date,
              expected_date: o.expected_date ?? "",
              total: o.total,
              currency: o.currency,
              status: o.status,
            }))}
          />
          <Button size="sm" className="rounded-xl bg-indigo-600 hover:bg-indigo-700" onClick={() => setAddOpen((p) => !p)}>
            <Plus className="h-4 w-4 mr-1" />
            New PO
          </Button>
        </div>
      </div>

      {/* Quick create form */}
      {addOpen && (
        <Card className="border-indigo-200 bg-indigo-50/40">
          <CardContent className="p-4">
            <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <Input
                placeholder="PO Number *"
                value={newPO.po_number}
                onChange={(e) => setNewPO((p) => ({ ...p, po_number: e.target.value }))}
                className="rounded-xl"
              />
              <select
                className="h-10 rounded-xl border border-input bg-background px-3 text-sm"
                value={newPO.supplier_id}
                onChange={(e) => setNewPO((p) => ({ ...p, supplier_id: e.target.value }))}
              >
                <option value="">Select Supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <Input
                type="date"
                placeholder="Expected date"
                value={newPO.expected_date}
                onChange={(e) => setNewPO((p) => ({ ...p, expected_date: e.target.value }))}
                className="rounded-xl"
              />
              <Input
                placeholder="Notes"
                value={newPO.notes}
                onChange={(e) => setNewPO((p) => ({ ...p, notes: e.target.value }))}
                className="rounded-xl"
              />
              {/* Currency picker — FX snapshot happens server-side. */}
              <select
                className="h-10 rounded-xl border border-input bg-background px-3 text-sm"
                value={newPO.currency}
                onChange={(e) => setNewPO((p) => ({ ...p, currency: e.target.value }))}
                title="Document currency"
              >
                {ALL_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
                ))}
              </select>
              <div className="col-span-2 md:col-span-4 flex gap-2 justify-end">
                <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => setAddOpen(false)}>Cancel</Button>
                <Button type="submit" size="sm" className="rounded-xl bg-indigo-600 hover:bg-indigo-700" disabled={saving}>
                  {saving ? "Saving…" : "Create PO"}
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
                <th className="px-4 py-3 text-left">PO Number</th>
                <th className="px-4 py-3 text-left">Supplier</th>
                <th className="px-4 py-3 text-left">Order Date</th>
                <th className="px-4 py-3 text-left">Expected</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-left">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                    <ShoppingCart className="h-10 w-10 mx-auto mb-2 opacity-30" />
                    No purchase orders found
                  </td>
                </tr>
              ) : (
                filtered.map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50 transition-colors cursor-pointer"
                    onClick={() => router.push(`/dashboard/purchases/${po.id}`)}>
                    <td className="px-4 py-3 font-medium text-emerald-700 hover:underline flex items-center gap-1">
                      {po.po_number} <ExternalLink className="h-3 w-3 opacity-40" />
                    </td>
                    <td className="px-4 py-3 text-slate-600">{po.suppliers?.name ?? "—"}</td>
                    <td className="px-4 py-3 text-slate-500 text-xs">
                      {po.order_date ? format(new Date(po.order_date), "MMM d, yyyy") : "—"}
                    </td>
                    <td className="px-4 py-3 text-slate-500 text-xs">
                      {po.expected_date ? format(new Date(po.expected_date), "MMM d, yyyy") : "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-800">
                      {po.currency} {Number(po.total).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <Badge className={`text-xs ${STATUS_COLORS[po.status] ?? ""}`}>
                        {po.status.replace("_", " ")}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      {po.status === "draft" && (
                        <Button size="sm" variant="outline" className="rounded-lg text-xs h-7"
                          onClick={(e) => { e.stopPropagation(); handleStatusChange(po.id, "sent"); }}>
                          Mark Sent
                        </Button>
                      )}
                      {po.status === "sent" && (
                        <Button size="sm" variant="outline" className="rounded-lg text-xs h-7"
                          onClick={(e) => { e.stopPropagation(); handleStatusChange(po.id, "confirmed"); }}>
                          Confirm
                        </Button>
                      )}
                      {po.status === "confirmed" && (
                        <Button size="sm" variant="outline" className="rounded-lg text-xs h-7"
                          onClick={(e) => { e.stopPropagation(); handleStatusChange(po.id, "received"); }}>
                          Mark Received
                        </Button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
