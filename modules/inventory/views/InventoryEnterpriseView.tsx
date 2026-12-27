"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  Search, Plus, Package, AlertTriangle, ArrowDownUp, X, ArrowDown, ArrowUp,
  History, ClipboardList, BarChart3,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CsvToolbar } from "@/components/ui/CsvToolbar";

type Tab = "items" | "movements" | "stock-count";

interface InventoryItem {
  id: string;
  name: string;
  sku: string | null;
  uom: string;
  on_hand_qty: number;
  reserved_qty: number;
  reorder_point: number;
  max_stock_level: number | null;
  cost_price: number | null;
  currency: string;
  location: string | null;
  category: string | null;
  barcode: string | null;
  lead_time_days: number | null;
  is_active: boolean;
  supplier_id: string | null;
  suppliers?: { id: string; name: string } | null;
}

interface Movement {
  id: string;
  type: string;
  qty: number;
  qty_before: number;
  qty_after: number;
  unit_cost: number | null;
  source_type: string | null;
  notes: string | null;
  created_at: string;
  inventory_items?: { name: string; sku: string | null; uom: string } | null;
}

interface StockCount {
  id: string;
  count_number: string;
  status: string;
  count_date: string;
  notes: string | null;
  stock_count_items?: { id: string }[];
}

interface Props {
  initialItems: InventoryItem[];
  suppliers?: { id: string; name: string }[];
}

const MOVEMENT_COLORS: Record<string, string> = {
  in: "bg-green-100 text-green-700",
  out: "bg-red-100 text-red-700",
  adjust: "bg-amber-100 text-amber-700",
  transfer: "bg-blue-100 text-blue-700",
};

const COUNT_STATUS_COLORS: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600",
  counting: "bg-blue-100 text-blue-700",
  completed: "bg-green-100 text-green-700",
  cancelled: "bg-red-100 text-red-700",
};

interface AdjustState {
  itemId: string;
  itemName: string;
  type: "in" | "out" | "adjust";
  qty: string;
  notes: string;
}

export function InventoryEnterpriseView({ initialItems, suppliers = [] }: Props) {
  const [tab, setTab] = useState<Tab>("items");
  const [items, setItems] = useState(initialItems);
  const [search, setSearch] = useState("");
  const [showLowStock, setShowLowStock] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [newItem, setNewItem] = useState({
    name: "", sku: "", uom: "unit", reorder_point: 0, cost_price: "",
    category: "", barcode: "", lead_time_days: "", max_stock_level: "", supplier_id: "",
  });
  const [saving, setSaving] = useState(false);
  const [adjusting, setAdjusting] = useState<AdjustState | null>(null);
  const [adjustSaving, setAdjustSaving] = useState(false);

  // Movements
  const [movements, setMovements] = useState<Movement[]>([]);
  const [movLoading, setMovLoading] = useState(false);
  const [movFilter, setMovFilter] = useState("");

  // Stock counts
  const [counts, setCounts] = useState<StockCount[]>([]);
  const [countLoading, setCountLoading] = useState(false);
  const [newCountNum, setNewCountNum] = useState("");
  const [countCreating, setCountCreating] = useState(false);

  const filtered = items.filter((item) => {
    const matchSearch = item.name.toLowerCase().includes(search.toLowerCase()) || item.sku?.toLowerCase().includes(search.toLowerCase());
    const matchLow = showLowStock ? item.on_hand_qty <= item.reorder_point : true;
    return matchSearch && matchLow;
  });

  const lowStockCount = items.filter((i) => i.on_hand_qty <= i.reorder_point).length;
  const totalItems = items.length;
  const totalValue = items.reduce((s, i) => s + Number(i.on_hand_qty) * Number(i.cost_price ?? 0), 0);

  useEffect(() => {
    if (tab === "movements" && movements.length === 0) {
      setMovLoading(true);
      fetch("/api/inventory/movements?limit=200")
        .then((r) => r.json())
        .then((data) => setMovements(Array.isArray(data) ? data : []))
        .catch(() => toast.error("Failed to load movements"))
        .finally(() => setMovLoading(false));
    }
    if (tab === "stock-count" && counts.length === 0) {
      setCountLoading(true);
      fetch("/api/inventory/stock-counts")
        .then((r) => r.json())
        .then((data) => setCounts(Array.isArray(data) ? data : []))
        .catch(() => toast.error("Failed to load stock counts"))
        .finally(() => setCountLoading(false));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newItem.name.trim()) { toast.error("Name required"); return; }
    setSaving(true);
    const res = await fetch("/api/inventory", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...newItem, cost_price: newItem.cost_price ? Number(newItem.cost_price) : null }),
    });
    setSaving(false);
    if (!res.ok) { toast.error("Failed"); return; }
    const created = await res.json();
    setItems((prev) => [created, ...prev]);
    setNewItem({ name: "", sku: "", uom: "unit", reorder_point: 0, cost_price: "", category: "", barcode: "", lead_time_days: "", max_stock_level: "", supplier_id: "" });
    setAddOpen(false);
    toast.success("Item added");
  }

  async function handleAdjust(e: React.FormEvent) {
    e.preventDefault();
    if (!adjusting) return;
    const qty = Number(adjusting.qty);
    if (!adjusting.qty || isNaN(qty) || qty < 0) { toast.error("Invalid quantity"); return; }
    setAdjustSaving(true);
    const res = await fetch(`/api/inventory/${adjusting.itemId}/adjust`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: adjusting.type, qty, notes: adjusting.notes }),
    });
    setAdjustSaving(false);
    if (!res.ok) { const err = await res.json().catch(() => ({})); toast.error(err.error ?? "Failed"); return; }
    const updated = await res.json();
    setItems((prev) => prev.map((i) => i.id === adjusting.itemId ? { ...i, on_hand_qty: updated.on_hand_qty } : i));
    toast.success(`Stock adjusted → ${updated.on_hand_qty} on hand`);
    setAdjusting(null);
    // Refresh movements list
    if (movements.length > 0) {
      fetch("/api/inventory/movements?limit=200")
        .then((r) => r.json())
        .then((data) => setMovements(Array.isArray(data) ? data : []))
        .catch(() => null);
    }
  }

  async function handleCreateCount(e: React.FormEvent) {
    e.preventDefault();
    if (!newCountNum.trim()) { toast.error("Count number required"); return; }
    setCountCreating(true);
    const res = await fetch("/api/inventory/stock-counts", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ count_number: newCountNum }),
    });
    setCountCreating(false);
    if (!res.ok) { toast.error("Failed to create stock count"); return; }
    const created = await res.json();
    setCounts((prev) => [created, ...prev]);
    setNewCountNum("");
    toast.success("Stock count created — all current items loaded");
  }

  const filteredMovements = movFilter
    ? movements.filter((m) => m.type === movFilter)
    : movements;

  const TABS = [
    { key: "items" as Tab, label: "Inventory Items", icon: Package },
    { key: "movements" as Tab, label: "Movement Log", icon: History },
    { key: "stock-count" as Tab, label: "Stock Count", icon: ClipboardList },
  ];

  return (
    <div className="space-y-5">
      {/* KPI bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { label: "Total SKUs", value: totalItems, icon: Package, color: "text-indigo-600", bg: "bg-indigo-50" },
          { label: "Low Stock Alerts", value: lowStockCount, icon: AlertTriangle, color: lowStockCount > 0 ? "text-red-600" : "text-green-600", bg: lowStockCount > 0 ? "bg-red-50" : "bg-green-50" },
          { label: "Inventory Value", value: `${totalValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}`, icon: BarChart3, color: "text-emerald-600", bg: "bg-emerald-50" },
        ].map((kpi) => (
          <Card key={kpi.label} className="border-slate-200/80 rounded-2xl">
            <CardContent className="p-4 flex gap-3 items-center">
              <div className={`p-2 rounded-lg ${kpi.bg}`}><kpi.icon className={`h-5 w-5 ${kpi.color}`} /></div>
              <div>
                <div className="text-xl font-bold text-slate-900">{kpi.value}</div>
                <div className="text-xs text-slate-500">{kpi.label}</div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Tab bar */}
      <div className="flex items-center gap-1 border-b border-slate-200 pb-0">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={cn("flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px",
              tab === t.key ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-800"
            )}>
            <t.icon className="h-3.5 w-3.5" />{t.label}
          </button>
        ))}
      </div>

      {/* ─── ITEMS TAB ─── */}
      {tab === "items" && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input placeholder="Search items…" className="pl-9 rounded-xl" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Button variant={showLowStock ? "default" : "outline"} size="sm" className="rounded-xl gap-1"
              onClick={() => setShowLowStock((p) => !p)}>
              <AlertTriangle className="h-4 w-4" />
              Low Stock ({lowStockCount})
            </Button>
            <div className="ml-auto flex items-center gap-2">
              <CsvToolbar
                exportFilename="inventory.csv"
                onExport={async () => items.map((i) => ({
                  name: i.name, sku: i.sku ?? "", uom: i.uom, category: i.category ?? "",
                  on_hand: i.on_hand_qty, reserved: i.reserved_qty, reorder_point: i.reorder_point,
                  cost_price: i.cost_price ?? "", barcode: i.barcode ?? "", lead_time_days: i.lead_time_days ?? "",
                  supplier: i.suppliers?.name ?? "",
                }))}
                importUrl="/api/inventory/import"
                onImportSuccess={() => window.location.reload()}
              />
              <Button size="sm" className="rounded-xl bg-indigo-600 hover:bg-indigo-700"
                onClick={() => setAddOpen((p) => !p)}>
                <Plus className="h-4 w-4 mr-1" />Add Item
              </Button>
            </div>
          </div>

          {addOpen && (
            <Card className="border-indigo-200 bg-indigo-50/40 rounded-xl">
              <CardContent className="p-4">
                <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                  <Input placeholder="Item name *" value={newItem.name} onChange={(e) => setNewItem((p) => ({ ...p, name: e.target.value }))} className="rounded-xl" />
                  <Input placeholder="SKU" value={newItem.sku} onChange={(e) => setNewItem((p) => ({ ...p, sku: e.target.value }))} className="rounded-xl" />
                  <Input placeholder="Category" value={newItem.category} onChange={(e) => setNewItem((p) => ({ ...p, category: e.target.value }))} className="rounded-xl" />
                  <Input placeholder="Barcode" value={newItem.barcode} onChange={(e) => setNewItem((p) => ({ ...p, barcode: e.target.value }))} className="rounded-xl" />
                  <Input placeholder="UOM (unit, kg…)" value={newItem.uom} onChange={(e) => setNewItem((p) => ({ ...p, uom: e.target.value }))} className="rounded-xl" />
                  <Input placeholder="Reorder point" type="number" min="0" step="0.001" value={newItem.reorder_point}
                    onChange={(e) => setNewItem((p) => ({ ...p, reorder_point: Number(e.target.value) }))} className="rounded-xl" />
                  <Input placeholder="Max stock level" type="number" min="0" step="0.001" value={newItem.max_stock_level}
                    onChange={(e) => setNewItem((p) => ({ ...p, max_stock_level: e.target.value }))} className="rounded-xl" />
                  <Input placeholder="Cost price" type="number" min="0" step="0.01" value={newItem.cost_price}
                    onChange={(e) => setNewItem((p) => ({ ...p, cost_price: e.target.value }))} className="rounded-xl" />
                  <Input placeholder="Lead time (days)" type="number" min="0" value={newItem.lead_time_days}
                    onChange={(e) => setNewItem((p) => ({ ...p, lead_time_days: e.target.value }))} className="rounded-xl" />
                  <select
                    value={newItem.supplier_id}
                    onChange={(e) => setNewItem((p) => ({ ...p, supplier_id: e.target.value }))}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">No preferred supplier</option>
                    {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <div className="col-span-2 md:col-span-4 flex gap-2 justify-end">
                    <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => setAddOpen(false)}>Cancel</Button>
                    <Button type="submit" size="sm" className="rounded-xl bg-indigo-600 hover:bg-indigo-700" disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {/* Adjust modal */}
          {adjusting && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
              <Card className="w-full max-w-sm mx-4 shadow-2xl">
                <CardContent className="p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <p className="font-semibold text-slate-900">Stock Adjustment</p>
                      <p className="text-xs text-slate-500 mt-0.5">{adjusting.itemName}</p>
                    </div>
                    <button onClick={() => setAdjusting(null)} className="text-slate-400 hover:text-slate-700"><X className="h-4 w-4" /></button>
                  </div>
                  <form onSubmit={handleAdjust} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label>Type</Label>
                      <div className="flex gap-2">
                        {(["in", "out", "adjust"] as const).map((t) => (
                          <button key={t} type="button"
                            onClick={() => setAdjusting((p) => p ? { ...p, type: t } : p)}
                            className={`flex-1 py-2 rounded-lg border text-sm font-medium capitalize transition-colors ${adjusting.type === t ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"}`}>
                            {t === "in" ? "Receive" : t === "out" ? "Remove" : "Set to"}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Quantity</Label>
                      <Input type="number" min="0" step="0.001"
                        placeholder={adjusting.type === "adjust" ? "New total" : "Qty to adjust"}
                        value={adjusting.qty} onChange={(e) => setAdjusting((p) => p ? { ...p, qty: e.target.value } : p)}
                        className="rounded-xl" autoFocus />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Notes</Label>
                      <Input placeholder="Reason…" value={adjusting.notes}
                        onChange={(e) => setAdjusting((p) => p ? { ...p, notes: e.target.value } : p)}
                        className="rounded-xl" />
                    </div>
                    <div className="flex gap-2 pt-1">
                      <Button type="button" variant="outline" size="sm" className="flex-1 rounded-xl" onClick={() => setAdjusting(null)}>Cancel</Button>
                      <Button type="submit" size="sm" className="flex-1 rounded-xl bg-indigo-600 hover:bg-indigo-700" disabled={adjustSaving}>
                        {adjustSaving ? "Saving…" : "Apply"}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            </div>
          )}

          <Card className="border-slate-200/80 overflow-hidden rounded-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wide">
                  <tr>
                    <th className="px-3 sm:px-4 py-3 text-left">Name / SKU</th>
                    <th className="px-4 py-3 text-left hidden md:table-cell">Category</th>
                    <th className="px-4 py-3 text-left hidden lg:table-cell">Supplier</th>
                    <th className="px-3 sm:px-4 py-3 text-right">On Hand</th>
                    <th className="px-4 py-3 text-right hidden md:table-cell">Available</th>
                    <th className="px-4 py-3 text-right hidden lg:table-cell">Reorder Pt</th>
                    <th className="px-4 py-3 text-right hidden xl:table-cell">Cost / Unit</th>
                    <th className="px-4 py-3 text-right hidden xl:table-cell">Value</th>
                    <th className="px-3 sm:px-4 py-3 text-left">Status</th>
                    <th className="px-3 sm:px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.length === 0 ? (
                    <tr><td colSpan={10} className="px-4 py-12 text-center text-slate-400">
                      <Package className="h-10 w-10 mx-auto mb-2 opacity-30" />
                      No inventory items found
                    </td></tr>
                  ) : filtered.map((item) => {
                    const available = Number(item.on_hand_qty) - Number(item.reserved_qty);
                    const isLow = Number(item.on_hand_qty) <= Number(item.reorder_point);
                    const itemValue = Number(item.on_hand_qty) * Number(item.cost_price ?? 0);
                    const supplierName = item.suppliers?.name ?? null;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-3 sm:px-4 py-3 max-w-[180px] sm:max-w-none">
                          <p className="font-medium text-slate-900 truncate">{item.name}</p>
                          {item.sku && <p className="text-xs text-slate-400 truncate">{item.sku} · {item.uom}</p>}
                          {item.barcode && <p className="text-xs text-slate-300 truncate hidden sm:block">#{item.barcode}</p>}
                          {/* Mobile-only compact metadata */}
                          <p className="text-[10px] text-slate-400 md:hidden mt-0.5">
                            {item.category ?? ""}{item.category && supplierName ? " · " : ""}{supplierName ?? ""}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-slate-500 text-xs hidden md:table-cell">{item.category ?? "—"}</td>
                        <td className="px-4 py-3 text-slate-600 text-xs hidden lg:table-cell">{supplierName ?? "—"}</td>
                        <td className="px-3 sm:px-4 py-3 text-right font-semibold text-slate-800 tabular-nums">{Number(item.on_hand_qty).toLocaleString()}</td>
                        <td className={`px-4 py-3 text-right font-medium hidden md:table-cell tabular-nums ${available <= 0 ? "text-red-600" : "text-slate-800"}`}>
                          {available.toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-500 hidden lg:table-cell tabular-nums">{Number(item.reorder_point).toLocaleString()}</td>
                        <td className="px-4 py-3 text-right text-slate-600 text-xs hidden xl:table-cell tabular-nums">
                          {item.cost_price ? Number(item.cost_price).toLocaleString(undefined, { minimumFractionDigits: 2 }) : "—"}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-700 text-xs font-medium hidden xl:table-cell tabular-nums">
                          {itemValue > 0 ? itemValue.toLocaleString(undefined, { minimumFractionDigits: 2 }) : "—"}
                        </td>
                        <td className="px-3 sm:px-4 py-3">
                          <div className="flex flex-col gap-1">
                            {isLow
                              ? <Badge className="bg-red-100 text-red-700 text-[10px] sm:text-xs gap-1 w-fit px-1.5 sm:px-2"><AlertTriangle className="h-2.5 w-2.5" />Low</Badge>
                              : <Badge className="bg-green-100 text-green-700 text-[10px] sm:text-xs w-fit px-1.5 sm:px-2">OK</Badge>}
                            {isLow && item.supplier_id && (
                              <Badge className="bg-amber-100 text-amber-700 text-[10px] sm:text-xs w-fit px-1.5 sm:px-2 cursor-pointer" title="Auto-PO suggested for this supplier">
                                Auto-PO ↑
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="px-3 sm:px-4 py-3">
                          <Button size="sm" variant="ghost" className="h-9 w-9 sm:h-7 sm:w-7 p-0 rounded-lg hover:bg-indigo-50 hover:text-indigo-600"
                            onClick={() => setAdjusting({ itemId: item.id, itemName: item.name, type: "in", qty: "", notes: "" })}
                            title="Adjust stock">
                            <ArrowDownUp className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* ─── MOVEMENTS TAB ─── */}
      {tab === "movements" && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Label className="text-sm text-slate-600">Filter:</Label>
            {["", "in", "out", "adjust", "transfer"].map((t) => (
              <Button key={t} size="sm" variant={movFilter === t ? "default" : "outline"}
                className={cn("rounded-lg h-8 capitalize", movFilter === t && "bg-indigo-600")}
                onClick={() => setMovFilter(t)}>
                {t === "" ? "All" : t}
              </Button>
            ))}
          </div>

          <Card className="border-slate-200/80 rounded-2xl overflow-hidden">
            <CardHeader className="pb-3 px-5">
              <CardTitle className="text-base flex items-center gap-2">
                <History className="h-4 w-4 text-indigo-600" />
                Movement History
                <span className="text-xs text-slate-400 font-normal">({filteredMovements.length} records)</span>
              </CardTitle>
            </CardHeader>
            {movLoading ? (
              <div className="py-10 text-center text-slate-400 text-sm">Loading movements…</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
                    <tr>
                      <th className="px-5 py-3 text-left">Date & Time</th>
                      <th className="px-5 py-3 text-left">Item</th>
                      <th className="px-5 py-3 text-center">Type</th>
                      <th className="px-5 py-3 text-right">Qty</th>
                      <th className="px-5 py-3 text-right">Before</th>
                      <th className="px-5 py-3 text-right">After</th>
                      <th className="px-5 py-3 text-left">Source</th>
                      <th className="px-5 py-3 text-left">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredMovements.length === 0 ? (
                      <tr><td colSpan={8} className="px-5 py-10 text-center text-slate-400">
                        <History className="h-8 w-8 mx-auto mb-2 opacity-25" />
                        No movements recorded yet
                      </td></tr>
                    ) : filteredMovements.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50">
                        <td className="px-5 py-2.5 text-xs text-slate-500">
                          {m.created_at ? format(new Date(m.created_at), "dd MMM yyyy HH:mm") : "—"}
                        </td>
                        <td className="px-5 py-2.5">
                          <p className="font-medium text-slate-800 text-sm">{m.inventory_items?.name ?? "—"}</p>
                          {m.inventory_items?.sku && <p className="text-xs text-slate-400">{m.inventory_items.sku}</p>}
                        </td>
                        <td className="px-5 py-2.5 text-center">
                          <div className="flex items-center justify-center gap-1">
                            {m.type === "in" ? <ArrowDown className="h-3 w-3 text-green-600" /> : m.type === "out" ? <ArrowUp className="h-3 w-3 text-red-500" /> : null}
                            <Badge className={`text-xs ${MOVEMENT_COLORS[m.type] ?? "bg-slate-100 text-slate-600"}`}>{m.type}</Badge>
                          </div>
                        </td>
                        <td className={cn("px-5 py-2.5 text-right font-semibold",
                          m.type === "in" ? "text-green-600" : m.type === "out" ? "text-red-600" : "text-amber-600")}>
                          {m.type === "out" ? "-" : "+"}{Number(m.qty).toLocaleString()}
                        </td>
                        <td className="px-5 py-2.5 text-right text-slate-500 text-xs">{Number(m.qty_before).toLocaleString()}</td>
                        <td className="px-5 py-2.5 text-right text-slate-800 font-medium text-xs">{Number(m.qty_after).toLocaleString()}</td>
                        <td className="px-5 py-2.5 text-xs text-slate-400">
                          {m.source_type ? m.source_type.replace("_", " ") : "manual"}
                        </td>
                        <td className="px-5 py-2.5 text-xs text-slate-400 max-w-xs truncate">{m.notes ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ─── STOCK COUNT TAB ─── */}
      {tab === "stock-count" && (
        <div className="space-y-4">
          <Card className="border-indigo-200 bg-indigo-50/40 rounded-xl">
            <CardContent className="p-4">
              <p className="text-sm font-medium text-indigo-800 mb-3">Create New Stock Count</p>
              <form onSubmit={handleCreateCount} className="flex gap-3">
                <Input
                  placeholder="Count reference (e.g. SC-2026-001)"
                  value={newCountNum}
                  onChange={(e) => setNewCountNum(e.target.value)}
                  className="rounded-xl flex-1"
                  required
                />
                <Button type="submit" size="sm" className="rounded-xl bg-indigo-600 hover:bg-indigo-700" disabled={countCreating}>
                  {countCreating ? "Creating…" : "Create Count"}
                </Button>
              </form>
              <p className="text-xs text-indigo-600 mt-2">All active inventory items will be pre-loaded with current quantities for counting.</p>
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 rounded-2xl overflow-hidden">
            <CardHeader className="pb-3 px-5">
              <CardTitle className="text-base flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-indigo-600" />
                Stock Count History
              </CardTitle>
            </CardHeader>
            {countLoading ? (
              <div className="py-10 text-center text-slate-400 text-sm">Loading…</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
                    <tr>
                      <th className="px-5 py-3 text-left">Reference</th>
                      <th className="px-5 py-3 text-left">Date</th>
                      <th className="px-5 py-3 text-center">Status</th>
                      <th className="px-5 py-3 text-right">Items</th>
                      <th className="px-5 py-3 text-left">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {counts.length === 0 ? (
                      <tr><td colSpan={5} className="px-5 py-10 text-center text-slate-400">
                        <ClipboardList className="h-8 w-8 mx-auto mb-2 opacity-25" />
                        No stock counts yet
                      </td></tr>
                    ) : counts.map((sc) => (
                      <tr key={sc.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-medium text-slate-800">{sc.count_number}</td>
                        <td className="px-5 py-3 text-slate-500 text-xs">
                          {sc.count_date ? format(new Date(sc.count_date), "dd MMM yyyy") : "—"}
                        </td>
                        <td className="px-5 py-3 text-center">
                          <Badge className={`text-xs ${COUNT_STATUS_COLORS[sc.status] ?? ""}`}>{sc.status}</Badge>
                        </td>
                        <td className="px-5 py-3 text-right text-slate-600">{sc.stock_count_items?.length ?? 0}</td>
                        <td className="px-5 py-3 text-slate-400 text-xs">{sc.notes ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
