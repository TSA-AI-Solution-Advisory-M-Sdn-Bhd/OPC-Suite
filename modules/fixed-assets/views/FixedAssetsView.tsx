"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import {
  Building2,
  Plus,
  Loader2,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Trash2,
  TrendingDown,
  DollarSign,
  Package,
  Calculator,
  Archive,
} from "lucide-react";

interface FixedAsset {
  id: string;
  asset_number: string;
  name: string;
  description: string | null;
  category: string;
  location: string | null;
  purchase_date: string;
  purchase_price: number;
  currency: string;
  useful_life_months: number;
  depreciation_method: string;
  residual_value: number;
  accumulated_depreciation: number;
  net_book_value: number;
  status: string;
  disposed_date: string | null;
  disposed_amount: number | null;
  notes: string | null;
  created_at: string;
}

const CATEGORIES = [
  "equipment",
  "vehicle",
  "computer",
  "furniture",
  "building",
  "land",
  "machinery",
  "tools",
  "other",
] as const;

const STATUSES = ["active", "disposed", "written_off"] as const;

const CURRENCIES = ["MYR", "USD", "SGD", "EUR", "GBP"] as const;

const DEPRECIATION_METHODS = [
  { value: "straight_line", label: "Straight Line" },
  { value: "declining_balance", label: "Declining Balance" },
] as const;

const CATEGORY_COLOR: Record<string, string> = {
  equipment: "bg-blue-50 text-blue-700 border-blue-200",
  vehicle: "bg-amber-50 text-amber-700 border-amber-200",
  computer: "bg-violet-50 text-violet-700 border-violet-200",
  furniture: "bg-orange-50 text-orange-700 border-orange-200",
  building: "bg-slate-50 text-slate-700 border-slate-200",
  land: "bg-emerald-50 text-emerald-700 border-emerald-200",
  machinery: "bg-red-50 text-red-700 border-red-200",
  tools: "bg-cyan-50 text-cyan-700 border-cyan-200",
  other: "bg-gray-50 text-gray-600 border-gray-200",
};

const STATUS_COLOR: Record<string, string> = {
  active: "bg-green-100 text-green-700",
  disposed: "bg-slate-100 text-slate-600",
  written_off: "bg-red-100 text-red-600",
};

function fmtNum(n: number) {
  return n.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const INITIAL_FORM = {
  name: "",
  description: "",
  category: "equipment",
  location: "",
  purchase_date: "",
  purchase_price: "",
  currency: "MYR",
  useful_life_months: "60",
  depreciation_method: "straight_line",
  residual_value: "0",
  notes: "",
};

export function FixedAssetsView() {
  const [assets, setAssets] = useState<FixedAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [depreciatingId, setDepreciatingId] = useState<string | null>(null);
  const [disposingId, setDisposingId] = useState<string | null>(null);
  const [disposeAmount, setDisposeAmount] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (categoryFilter !== "all") params.set("category", categoryFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);
    const res = await fetch(`/api/fixed-assets?${params}`);
    if (res.ok) {
      setAssets(await res.json());
    } else {
      toast.error("Failed to load assets");
    }
    setLoading(false);
  }, [categoryFilter, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  function update(field: string, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function createAsset() {
    if (!form.name.trim()) {
      toast.error("Name is required");
      return;
    }
    if (!form.purchase_date) {
      toast.error("Purchase date is required");
      return;
    }
    if (!form.purchase_price || Number(form.purchase_price) <= 0) {
      toast.error("Purchase price must be greater than 0");
      return;
    }
    setSaving(true);
    const res = await fetch("/api/fixed-assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.name.trim(),
        description: form.description || undefined,
        category: form.category,
        location: form.location || undefined,
        purchase_date: form.purchase_date,
        purchase_price: parseFloat(form.purchase_price),
        currency: form.currency,
        useful_life_months: parseInt(form.useful_life_months) || 60,
        depreciation_method: form.depreciation_method,
        residual_value: parseFloat(form.residual_value) || 0,
        notes: form.notes || undefined,
      }),
    });
    setSaving(false);
    if (res.ok) {
      toast.success("Asset created");
      setForm(INITIAL_FORM);
      setShowForm(false);
      load();
    } else {
      const e = await res.json().catch(() => ({ error: "Failed" }));
      toast.error(e.error || "Failed to create asset");
    }
  }

  async function depreciate(id: string) {
    setDepreciatingId(id);
    const res = await fetch(`/api/fixed-assets/${id}/depreciate`, {
      method: "POST",
    });
    setDepreciatingId(null);
    if (res.ok) {
      const data = await res.json();
      toast.success(data.message || "Depreciation applied");
      load();
    } else {
      const e = await res.json().catch(() => ({ error: "Failed" }));
      toast.error(e.error || "Depreciation failed");
    }
  }

  async function dispose(id: string) {
    const res = await fetch(`/api/fixed-assets/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: "disposed",
        disposed_date: new Date().toISOString().slice(0, 10),
        disposed_amount: parseFloat(disposeAmount) || 0,
      }),
    });
    setDisposingId(null);
    setDisposeAmount("");
    if (res.ok) {
      toast.success("Asset disposed");
      load();
    } else {
      const e = await res.json().catch(() => ({ error: "Failed" }));
      toast.error(e.error || "Failed to dispose asset");
    }
  }

  async function deleteAsset(id: string) {
    if (!confirm("Delete this asset permanently?")) return;
    const res = await fetch(`/api/fixed-assets/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Asset deleted");
      load();
    } else {
      toast.error("Failed to delete asset");
    }
  }

  const activeAssets = assets.filter((a) => a.status === "active");
  const totalValue = activeAssets.reduce(
    (s, a) => s + Number(a.purchase_price),
    0,
  );
  const totalNBV = activeAssets.reduce(
    (s, a) => s + Number(a.net_book_value),
    0,
  );
  const totalDep = assets.reduce(
    (s, a) => s + Number(a.accumulated_depreciation),
    0,
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="crm-title text-2xl font-semibold text-slate-900 flex items-center gap-2">
            <Building2 className="h-6 w-6 text-indigo-600" />
            Fixed Assets
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track and depreciate company assets
          </p>
        </div>
        <Button
          onClick={() => setShowForm((v) => !v)}
          className="bg-indigo-600 hover:bg-indigo-700 text-white"
        >
          {showForm ? (
            <>
              <ChevronUp className="h-4 w-4 mr-2" />
              Close
            </>
          ) : (
            <>
              <Plus className="h-4 w-4 mr-2" />
              Add Asset
            </>
          )}
        </Button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          {
            label: "Total Assets Value",
            value: fmtNum(totalValue),
            icon: DollarSign,
            color: "text-indigo-600",
          },
          {
            label: "Net Book Value",
            value: fmtNum(totalNBV),
            icon: TrendingDown,
            color: "text-blue-600",
          },
          {
            label: "Total Depreciation",
            value: fmtNum(totalDep),
            icon: Calculator,
            color: "text-amber-600",
          },
          {
            label: "Asset Count",
            value: String(activeAssets.length),
            icon: Package,
            color: "text-green-600",
          },
        ].map((stat) => (
          <div key={stat.label} className="crm-shell rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-1">
              <stat.icon className={cn("h-4 w-4", stat.color)} />
              <span className="text-xs text-slate-500">{stat.label}</span>
            </div>
            <div className={cn("text-xl font-bold", stat.color)}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Inline add form */}
      {showForm && (
        <div className="crm-shell rounded-2xl p-5 space-y-4 border border-indigo-100">
          <h2 className="font-semibold text-slate-900 flex items-center gap-2">
            <Plus className="h-4 w-4 text-indigo-600" />
            New Fixed Asset
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <Label className="text-sm font-medium">Name *</Label>
              <Input
                value={form.name}
                onChange={(e) => update("name", e.target.value)}
                placeholder="e.g. Office Laptop"
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-sm font-medium">Category</Label>
              <select
                value={form.category}
                onChange={(e) => update("category", e.target.value)}
                className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label className="text-sm font-medium">Location</Label>
              <Input
                value={form.location}
                onChange={(e) => update("location", e.target.value)}
                placeholder="e.g. HQ Office"
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-sm font-medium">Purchase Date *</Label>
              <Input
                type="date"
                value={form.purchase_date}
                onChange={(e) => update("purchase_date", e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-sm font-medium">Purchase Price *</Label>
              <Input
                type="number"
                value={form.purchase_price}
                onChange={(e) => update("purchase_price", e.target.value)}
                placeholder="0.00"
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-sm font-medium">Currency</Label>
              <select
                value={form.currency}
                onChange={(e) => update("currency", e.target.value)}
                className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label className="text-sm font-medium">Useful Life (months)</Label>
              <Input
                type="number"
                value={form.useful_life_months}
                onChange={(e) => update("useful_life_months", e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-sm font-medium">Depreciation Method</Label>
              <select
                value={form.depreciation_method}
                onChange={(e) => update("depreciation_method", e.target.value)}
                className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white"
              >
                {DEPRECIATION_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label className="text-sm font-medium">Residual Value</Label>
              <Input
                type="number"
                value={form.residual_value}
                onChange={(e) => update("residual_value", e.target.value)}
                placeholder="0.00"
                className="mt-1"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-sm font-medium">Description</Label>
              <textarea
                value={form.description}
                onChange={(e) => update("description", e.target.value)}
                rows={2}
                className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2 resize-none"
                placeholder="Asset description…"
              />
            </div>
            <div>
              <Label className="text-sm font-medium">Notes</Label>
              <textarea
                value={form.notes}
                onChange={(e) => update("notes", e.target.value)}
                rows={2}
                className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2 resize-none"
                placeholder="Additional notes…"
              />
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <Button
              variant="outline"
              onClick={() => {
                setShowForm(false);
                setForm(INITIAL_FORM);
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={createAsset}
              disabled={saving}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Saving…
                </>
              ) : (
                "Create Asset"
              )}
            </Button>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white"
        >
          <option value="all">All Categories</option>
          {CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white"
        >
          <option value="all">All Statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())}
            </option>
          ))}
        </select>
        <Button variant="outline" size="sm" onClick={load}>
          <RefreshCw className="h-4 w-4 mr-1" /> Refresh
        </Button>
      </div>

      {/* Assets table */}
      {loading ? (
        <div className="flex items-center gap-2 text-slate-500 text-sm p-6">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading fixed assets…
        </div>
      ) : assets.length === 0 ? (
        <div className="text-center py-16 text-slate-400">
          <Building2 className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p>No fixed assets found</p>
          <Button
            size="sm"
            className="mt-3 bg-indigo-600 hover:bg-indigo-700 text-white"
            onClick={() => setShowForm(true)}
          >
            <Plus className="h-4 w-4 mr-1" /> Add first asset
          </Button>
        </div>
      ) : (
        <div className="crm-shell rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/50">
                  <th className="text-left p-3 font-medium text-slate-600">
                    Asset #
                  </th>
                  <th className="text-left p-3 font-medium text-slate-600">
                    Name
                  </th>
                  <th className="text-left p-3 font-medium text-slate-600">
                    Category
                  </th>
                  <th className="text-left p-3 font-medium text-slate-600">
                    Purchase Date
                  </th>
                  <th className="text-right p-3 font-medium text-slate-600">
                    Purchase Price
                  </th>
                  <th className="text-left p-3 font-medium text-slate-600">
                    Depreciation
                  </th>
                  <th className="text-right p-3 font-medium text-slate-600">
                    Net Book Value
                  </th>
                  <th className="text-left p-3 font-medium text-slate-600">
                    Status
                  </th>
                  <th className="p-3 font-medium text-slate-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {assets.map((asset) => {
                  const price = Number(asset.purchase_price);
                  const accDep = Number(asset.accumulated_depreciation);
                  const nbv = Number(asset.net_book_value);
                  const depPct = price > 0 ? (accDep / price) * 100 : 0;

                  return (
                    <tr
                      key={asset.id}
                      className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors"
                    >
                      <td className="p-3">
                        <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded font-mono">
                          {asset.asset_number}
                        </code>
                      </td>
                      <td className="p-3">
                        <div className="font-medium text-slate-800">
                          {asset.name}
                        </div>
                        {asset.location && (
                          <div className="text-xs text-slate-400">
                            {asset.location}
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        <Badge
                          className={cn(
                            "text-xs",
                            CATEGORY_COLOR[asset.category] ||
                              CATEGORY_COLOR.other,
                          )}
                        >
                          {asset.category.replace("_", " ")}
                        </Badge>
                      </td>
                      <td className="p-3 text-slate-600">
                        {format(new Date(asset.purchase_date), "dd MMM yyyy")}
                      </td>
                      <td className="p-3 text-right font-medium">
                        {asset.currency} {fmtNum(price)}
                      </td>
                      <td className="p-3">
                        <div className="space-y-1">
                          <div className="text-xs text-slate-500">
                            {asset.currency} {fmtNum(accDep)}
                          </div>
                          <div className="w-24 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-amber-500 transition-all"
                              style={{
                                width: `${Math.min(depPct, 100)}%`,
                              }}
                            />
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {depPct.toFixed(1)}% depreciated
                          </div>
                        </div>
                      </td>
                      <td className="p-3 text-right font-medium text-indigo-600">
                        {asset.currency} {fmtNum(nbv)}
                      </td>
                      <td className="p-3">
                        <Badge
                          className={cn(
                            "text-xs",
                            STATUS_COLOR[asset.status] || "",
                          )}
                        >
                          {asset.status.replace("_", " ")}
                        </Badge>
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-1">
                          {asset.status === "active" && (
                            <>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-amber-600 hover:text-amber-700 hover:bg-amber-50 h-8 px-2"
                                onClick={() => depreciate(asset.id)}
                                disabled={depreciatingId === asset.id}
                                title="Run monthly depreciation"
                              >
                                {depreciatingId === asset.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <TrendingDown className="h-3.5 w-3.5" />
                                )}
                              </Button>

                              {disposingId === asset.id ? (
                                <div className="flex items-center gap-1">
                                  <Input
                                    type="number"
                                    placeholder="Sale amt"
                                    value={disposeAmount}
                                    onChange={(e) =>
                                      setDisposeAmount(e.target.value)
                                    }
                                    className="h-8 w-24 text-xs"
                                  />
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-green-600 hover:bg-green-50 h-8 px-2 text-xs"
                                    onClick={() => dispose(asset.id)}
                                  >
                                    OK
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-slate-400 hover:bg-slate-50 h-8 px-2 text-xs"
                                    onClick={() => {
                                      setDisposingId(null);
                                      setDisposeAmount("");
                                    }}
                                  >
                                    ✕
                                  </Button>
                                </div>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-slate-500 hover:text-slate-700 hover:bg-slate-50 h-8 px-2"
                                  onClick={() => setDisposingId(asset.id)}
                                  title="Dispose asset"
                                >
                                  <Archive className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-400 hover:text-red-600 hover:bg-red-50 h-8 px-2"
                            onClick={() => deleteAsset(asset.id)}
                            title="Delete asset"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
