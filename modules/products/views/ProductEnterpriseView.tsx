"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  Search, Plus, Package, Grid3X3, List, Tag, AlertTriangle,
  TrendingUp, BarChart3, Eye, EyeOff,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CsvToolbar } from "@/components/ui/CsvToolbar";

interface Product {
  id: string;
  name: string;
  description: string | null;
  sku: string | null;
  price: number | null;
  currency: string;
  category: string | null;
  tags: string[];
  is_active: boolean;
  created_at: string;
}

interface InventoryItem {
  id: string;
  product_id: string | null;
  on_hand_qty: number;
  reserved_qty: number;
  reorder_point: number;
}

interface Props {
  initialProducts: Product[];
  inventoryItems: InventoryItem[];
}

type ViewMode = "table" | "grid";

export function ProductEnterpriseView({ initialProducts, inventoryItems }: Props) {
  const [products, setProducts] = useState(initialProducts);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [showInactive, setShowInactive] = useState(false);

  // Build category list from data
  const categories = useMemo(() => {
    const cats = Array.from(new Set(products.map((p) => p.category).filter(Boolean))) as string[];
    return cats.sort();
  }, [products]);

  // Create inventory map for quick lookup
  const inventoryMap = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    for (const item of inventoryItems) {
      if (item.product_id) map.set(item.product_id, item);
    }
    return map;
  }, [inventoryItems]);

  const filtered = products.filter((p) => {
    const matchSearch =
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.sku?.toLowerCase().includes(search.toLowerCase()) ||
      p.category?.toLowerCase().includes(search.toLowerCase()) ||
      p.description?.toLowerCase().includes(search.toLowerCase());
    const matchCategory = categoryFilter === "all" || p.category === categoryFilter;
    const matchActive = showInactive ? true : p.is_active;
    return matchSearch && matchCategory && matchActive;
  });

  async function toggleActive(id: string, isActive: boolean) {
    const res = await fetch(`/api/products/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !isActive }),
    });
    if (!res.ok) { toast.error("Update failed"); return; }
    setProducts((prev) => prev.map((p) => p.id === id ? { ...p, is_active: !isActive } : p));
    toast.success(!isActive ? "Product activated" : "Product deactivated");
  }

  const totalActive = products.filter((p) => p.is_active).length;
  const totalValue = products.reduce((s, p) => s + (p.price ?? 0), 0);
  const lowStockCount = products.filter((p) => {
    const inv = inventoryMap.get(p.id);
    return inv && Number(inv.on_hand_qty) <= Number(inv.reorder_point);
  }).length;

  return (
    <div className="flex gap-6">
      {/* Left category sidebar */}
      <div className="w-48 flex-shrink-0 space-y-1">
        <p className="text-xs uppercase text-slate-400 font-semibold tracking-wider px-2 mb-2">Categories</p>
        {[{ label: "All Products", value: "all" }, ...categories.map((c) => ({ label: c, value: c }))].map((cat) => {
          const count = cat.value === "all"
            ? products.filter((p) => showInactive || p.is_active).length
            : products.filter((p) => p.category === cat.value && (showInactive || p.is_active)).length;
          return (
            <button
              key={cat.value}
              onClick={() => setCategoryFilter(cat.value)}
              className={cn(
                "w-full text-left px-3 py-2 rounded-xl text-sm flex items-center justify-between transition-colors",
                categoryFilter === cat.value
                  ? "bg-indigo-600 text-white font-medium"
                  : "text-slate-600 hover:bg-slate-100"
              )}
            >
              <span className="flex items-center gap-2">
                <Tag className="h-3.5 w-3.5 opacity-60" />
                {cat.label}
              </span>
              <span className={cn("text-xs rounded-full px-1.5 py-0.5",
                categoryFilter === cat.value ? "bg-white/20 text-white" : "bg-slate-200 text-slate-500"
              )}>{count}</span>
            </button>
          );
        })}
        {categories.length === 0 && (
          <p className="text-xs text-slate-400 px-3 italic">Set categories on products to organize here</p>
        )}
      </div>

      {/* Right main content */}
      <div className="flex-1 space-y-4 min-w-0">
        {/* KPI row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            { label: "Active Products", value: totalActive, icon: Package, color: "text-indigo-600", bg: "bg-indigo-50" },
            { label: "Low Stock Items", value: lowStockCount, icon: AlertTriangle, color: lowStockCount > 0 ? "text-red-600" : "text-green-600", bg: lowStockCount > 0 ? "bg-red-50" : "bg-green-50" },
            { label: "Avg Price", value: totalActive > 0 ? `${(totalValue / totalActive).toLocaleString(undefined, { maximumFractionDigits: 2 })}` : "—", icon: BarChart3, color: "text-emerald-600", bg: "bg-emerald-50" },
          ].map((kpi) => (
            <Card key={kpi.label} className="border-slate-200/80 rounded-xl">
              <CardContent className="p-3 flex gap-3 items-center">
                <div className={`p-1.5 rounded-lg ${kpi.bg}`}><kpi.icon className={`h-4 w-4 ${kpi.color}`} /></div>
                <div>
                  <div className="text-lg font-bold text-slate-900">{kpi.value}</div>
                  <div className="text-[11px] text-slate-500">{kpi.label}</div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Toolbar */}
        <div className="flex items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input placeholder="Search products…" className="pl-9 rounded-xl"
              value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Button variant="outline" size="sm" className="rounded-xl gap-1 text-xs"
            onClick={() => setShowInactive((p) => !p)}>
            {showInactive ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showInactive ? "Hide Inactive" : "Show Inactive"}
          </Button>
          <div className="flex gap-1 ml-auto">
            <Button variant={viewMode === "table" ? "default" : "outline"} size="sm"
              className={cn("rounded-lg h-9 w-9 p-0", viewMode === "table" && "bg-indigo-600")}
              onClick={() => setViewMode("table")}>
              <List className="h-4 w-4" />
            </Button>
            <Button variant={viewMode === "grid" ? "default" : "outline"} size="sm"
              className={cn("rounded-lg h-9 w-9 p-0", viewMode === "grid" && "bg-indigo-600")}
              onClick={() => setViewMode("grid")}>
              <Grid3X3 className="h-4 w-4" />
            </Button>
          </div>
          <CsvToolbar
            exportFilename="products.csv"
            onExport={async () => products.map((p) => ({
              name: p.name, sku: p.sku ?? "", category: p.category ?? "",
              price: p.price ?? "", currency: p.currency, description: p.description ?? "",
              is_active: p.is_active,
            }))}
            importUrl="/api/products/import"
            onImportSuccess={() => window.location.reload()}
          />
          <Link href="/dashboard/products/new">
            <Button size="sm" className="rounded-xl bg-indigo-600 hover:bg-indigo-700 gap-1">
              <Plus className="h-4 w-4" />Add Product
            </Button>
          </Link>
        </div>

        {/* Table view */}
        {viewMode === "table" && (
          <Card className="border-slate-200/80 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
                  <tr>
                    <th className="px-5 py-3 text-left">Product</th>
                    <th className="px-5 py-3 text-left w-28">SKU</th>
                    <th className="px-5 py-3 text-left w-32">Category</th>
                    <th className="px-5 py-3 text-right w-28">Price</th>
                    <th className="px-5 py-3 text-right w-28">Stock</th>
                    <th className="px-5 py-3 text-center w-24">Status</th>
                    <th className="px-5 py-3 w-16" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-12 text-center text-slate-400">
                        <Package className="h-8 w-8 mx-auto mb-2 opacity-25" />
                        No products found
                      </td>
                    </tr>
                  ) : filtered.map((p) => {
                    const inv = inventoryMap.get(p.id);
                    const onHand = inv ? Number(inv.on_hand_qty) : null;
                    const reorderPt = inv ? Number(inv.reorder_point) : 0;
                    const isLow = onHand !== null && onHand <= reorderPt;
                    return (
                      <tr key={p.id} className={cn("transition-colors", p.is_active ? "hover:bg-slate-50" : "bg-slate-50/60 opacity-60")}>
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-indigo-50 to-slate-100 flex items-center justify-center flex-shrink-0">
                              <Package className="h-4 w-4 text-indigo-400" />
                            </div>
                            <div>
                              <Link href={`/dashboard/products/${p.id}`}
                                className="font-medium text-slate-900 hover:text-indigo-600 transition-colors">
                                {p.name}
                              </Link>
                              {p.description && (
                                <p className="text-xs text-slate-400 mt-0.5 max-w-xs truncate">{p.description}</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3">
                          <span className="font-mono text-xs text-slate-500">{p.sku || "—"}</span>
                        </td>
                        <td className="px-5 py-3">
                          {p.category ? (
                            <span className="text-xs bg-slate-100 text-slate-600 rounded-full px-2 py-0.5">{p.category}</span>
                          ) : <span className="text-slate-300">—</span>}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {p.price != null ? (
                            <span className="font-semibold text-slate-800">
                              {p.currency} {Number(p.price).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </span>
                          ) : <span className="text-slate-300">—</span>}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {onHand !== null ? (
                            <span className={cn("font-medium text-sm",
                              isLow ? "text-red-600" : "text-slate-700")}>
                              {onHand.toLocaleString()}
                              {isLow && <AlertTriangle className="inline h-3 w-3 ml-1" />}
                            </span>
                          ) : <span className="text-slate-300 text-xs">Not tracked</span>}
                        </td>
                        <td className="px-5 py-3 text-center">
                          <Badge
                            className={cn("text-xs cursor-pointer select-none",
                              p.is_active ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"
                            )}
                            onClick={() => toggleActive(p.id, p.is_active)}
                          >
                            {p.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="px-5 py-3">
                          <Link href={`/dashboard/products/${p.id}`}>
                            <Button size="sm" variant="ghost" className="h-7 rounded-lg text-xs hover:bg-indigo-50 hover:text-indigo-600">
                              View
                            </Button>
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filtered.length > 0 && (
              <div className="border-t border-slate-100 px-5 py-2 bg-slate-50 text-xs text-slate-400">
                Showing {filtered.length} of {products.length} products
              </div>
            )}
          </Card>
        )}

        {/* Grid view */}
        {viewMode === "grid" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {filtered.length === 0 ? (
              <div className="col-span-4 py-16 text-center text-slate-400">
                <Package className="h-10 w-10 mx-auto mb-2 opacity-25" />
                No products found
              </div>
            ) : filtered.map((p) => {
              const inv = inventoryMap.get(p.id);
              const onHand = inv ? Number(inv.on_hand_qty) : null;
              const isLow = inv && Number(inv.on_hand_qty) <= Number(inv.reorder_point);
              return (
                <Link key={p.id} href={`/dashboard/products/${p.id}`}>
                  <Card className={cn("rounded-2xl border-slate-200/80 hover:border-indigo-300 transition-all hover:-translate-y-0.5 cursor-pointer h-full",
                    !p.is_active && "opacity-60")}>
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between mb-3">
                        <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-50 to-slate-100 flex items-center justify-center">
                          <Package className="h-5 w-5 text-indigo-400" />
                        </div>
                        <Badge className={`text-xs ${p.is_active ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}>
                          {p.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      <p className="font-semibold text-slate-900 text-sm leading-tight">{p.name}</p>
                      {p.sku && <p className="text-xs text-slate-400 mt-0.5">{p.sku}</p>}
                      {p.category && (
                        <span className="inline-block mt-2 text-xs bg-slate-100 text-slate-500 rounded-full px-2 py-0.5">{p.category}</span>
                      )}
                      <div className="mt-3 flex items-center justify-between">
                        {p.price != null ? (
                          <span className="font-bold text-slate-800">
                            {p.currency} {Number(p.price).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        ) : <span className="text-slate-300 text-sm">No price</span>}
                        {onHand !== null && (
                          <span className={cn("text-xs font-medium", isLow ? "text-red-500" : "text-slate-400")}>
                            {onHand} on hand{isLow && " ⚠"}
                          </span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
