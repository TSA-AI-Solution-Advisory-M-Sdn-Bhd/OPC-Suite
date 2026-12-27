"use client";

import { useState, useEffect, useCallback } from "react";
import { useCurrency } from "@/hooks/useCurrency";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { format, differenceInDays, isPast, addDays } from "date-fns";
import {
  Repeat, Plus, Trash2, Edit2, Calendar, DollarSign,
  AlertCircle, Pause, Play, Loader2, Search, Filter, TrendingUp,
} from "lucide-react";

const CATEGORIES = [
  "subscription", "rent", "utilities", "insurance", "loan_repayment",
  "equipment_lease", "license_fee", "maintenance", "professional_services",
  "communication", "other",
] as const;

type Category = typeof CATEGORIES[number];

const FREQUENCIES = ["weekly", "monthly", "quarterly", "annually"] as const;
type Frequency = typeof FREQUENCIES[number];

const CURRENCIES = ["MYR", "USD", "SGD", "EUR", "GBP"] as const;
const PAYMENT_METHODS = ["bank_transfer", "card", "cash", "cheque"] as const;

interface RecurringExpense {
  id: string;
  name: string;
  description: string | null;
  amount: number;
  currency: string;
  frequency: Frequency;
  category: Category;
  payment_method: string;
  start_date: string;
  end_date: string | null;
  next_due_date: string | null;
  is_active: boolean;
  auto_create_payment: boolean;
  auto_create_claim: boolean;
  notes: string | null;
  created_at: string;
}

const CATEGORY_COLOR: Record<string, string> = {
  subscription:          "bg-violet-50 text-violet-700 border-violet-200",
  rent:                  "bg-amber-50 text-amber-700 border-amber-200",
  utilities:             "bg-sky-50 text-sky-700 border-sky-200",
  insurance:             "bg-emerald-50 text-emerald-700 border-emerald-200",
  loan_repayment:        "bg-red-50 text-red-700 border-red-200",
  equipment_lease:       "bg-indigo-50 text-indigo-700 border-indigo-200",
  license_fee:           "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200",
  maintenance:           "bg-orange-50 text-orange-700 border-orange-200",
  professional_services: "bg-teal-50 text-teal-700 border-teal-200",
  communication:         "bg-cyan-50 text-cyan-700 border-cyan-200",
  other:                 "bg-gray-50 text-gray-600 border-gray-200",
};

const FREQUENCY_MULTIPLIER: Record<Frequency, number> = {
  weekly: 4.333,
  monthly: 1,
  quarterly: 1 / 3,
  annually: 1 / 12,
};

function toMonthly(amount: number, frequency: Frequency): number {
  return amount * FREQUENCY_MULTIPLIER[frequency];
}

function labelFromSnake(s: string): string {
  return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function getDueStatus(nextDue: string | null): "overdue" | "due_soon" | "ok" {
  if (!nextDue) return "ok";
  const d = new Date(nextDue);
  if (isPast(d) && differenceInDays(new Date(), d) > 0) return "overdue";
  if (differenceInDays(d, new Date()) <= 7) return "due_soon";
  return "ok";
}

const EMPTY_FORM = {
  name: "",
  description: "",
  amount: "",
  currency: "MYR",
  frequency: "monthly" as Frequency,
  category: "subscription" as Category,
  payment_method: "bank_transfer",
  start_date: "",
  end_date: "",
  auto_create_payment: true,
  auto_create_claim: false,
  notes: "",
};

export function RecurringExpensesView() {
  const defaultCurrency = useCurrency();
  const [items, setItems] = useState<RecurringExpense[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (statusFilter === "active") params.set("active", "true");
    if (statusFilter === "inactive") params.set("active", "false");
    if (categoryFilter !== "all") params.set("category", categoryFilter);
    const res = await fetch(`/api/recurring-expenses?${params}`);
    if (res.ok) {
      const data = await res.json();
      setItems(Array.isArray(data) ? data : []);
    } else {
      toast.error("Failed to load recurring expenses");
    }
    setLoading(false);
  }, [statusFilter, categoryFilter]);

  useEffect(() => { load(); }, [load]);

  const filtered = items.filter((item) =>
    !search ||
    item.name.toLowerCase().includes(search.toLowerCase()) ||
    (item.description || "").toLowerCase().includes(search.toLowerCase())
  );

  const activeItems = items.filter((i) => i.is_active);
  const totalMonthly = activeItems.reduce((s, i) => s + toMonthly(i.amount, i.frequency), 0);
  const dueThisWeek = activeItems.filter((i) => {
    if (!i.next_due_date) return false;
    const diff = differenceInDays(new Date(i.next_due_date), new Date());
    return diff >= 0 && diff <= 7;
  }).length;
  const annualProjection = totalMonthly * 12;

  function openNew() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, currency: defaultCurrency });
    setShowModal(true);
  }

  function openEdit(item: RecurringExpense) {
    setEditingId(item.id);
    setForm({
      name: item.name,
      description: item.description || "",
      amount: String(item.amount),
      currency: item.currency,
      frequency: item.frequency,
      category: item.category,
      payment_method: item.payment_method || "bank_transfer",
      start_date: item.start_date ? item.start_date.slice(0, 10) : "",
      end_date: item.end_date ? item.end_date.slice(0, 10) : "",
      auto_create_payment: item.auto_create_payment,
      auto_create_claim: item.auto_create_claim,
      notes: item.notes || "",
    });
    setShowModal(true);
  }

  function update(field: string, value: string | boolean) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function submit() {
    if (!form.name.trim()) { toast.error("Name is required"); return; }
    if (!form.amount || Number(form.amount) <= 0) { toast.error("Amount must be greater than 0"); return; }
    if (!form.start_date) { toast.error("Start date is required"); return; }
    setSaving(true);

    const payload = {
      name: form.name.trim(),
      description: form.description || null,
      amount: parseFloat(form.amount),
      currency: form.currency,
      frequency: form.frequency,
      category: form.category,
      payment_method: form.payment_method,
      start_date: form.start_date,
      end_date: form.end_date || null,
      auto_create_payment: form.auto_create_payment,
      auto_create_claim: form.auto_create_claim,
      notes: form.notes || null,
    };

    const url = editingId
      ? `/api/recurring-expenses/${editingId}`
      : "/api/recurring-expenses";
    const method = editingId ? "PATCH" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    setSaving(false);
    if (res.ok) {
      toast.success(editingId ? "Recurring expense updated" : "Recurring expense created");
      setShowModal(false);
      load();
    } else {
      const err = await res.json().catch(() => ({ error: "Failed" }));
      toast.error(err.error || "Failed to save");
    }
  }

  async function toggleActive(item: RecurringExpense) {
    const res = await fetch(`/api/recurring-expenses/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !item.is_active }),
    });
    if (res.ok) {
      toast.success(item.is_active ? "Paused" : "Activated");
      load();
    } else {
      toast.error("Failed to update status");
    }
  }

  async function deleteItem(item: RecurringExpense) {
    if (!confirm(`Delete "${item.name}"? This cannot be undone.`)) return;
    const res = await fetch(`/api/recurring-expenses/${item.id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Deleted");
      load();
    } else {
      toast.error("Failed to delete");
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="crm-title text-2xl font-semibold text-slate-900 flex items-center gap-2">
            <Repeat className="h-6 w-6 text-indigo-600" />
            Recurring Expenses
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">Manage subscriptions & recurring payments</p>
        </div>
        <Button onClick={openNew} className="bg-indigo-600 hover:bg-indigo-700 text-white">
          <Plus className="h-4 w-4 mr-2" />
          Add Recurring Expense
        </Button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          {
            label: "Total Monthly Cost",
            value: `${defaultCurrency} ${totalMonthly.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
            icon: DollarSign,
            color: "text-indigo-600",
            bg: "bg-indigo-50",
          },
          {
            label: "Active Subscriptions",
            value: activeItems.length,
            icon: Repeat,
            color: "text-emerald-600",
            bg: "bg-emerald-50",
          },
          {
            label: "Due This Week",
            value: dueThisWeek,
            icon: Calendar,
            color: dueThisWeek > 0 ? "text-amber-600" : "text-slate-600",
            bg: dueThisWeek > 0 ? "bg-amber-50" : "bg-slate-50",
          },
          {
            label: "Annual Projection",
            value: `${defaultCurrency} ${annualProjection.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
            icon: TrendingUp,
            color: "text-blue-600",
            bg: "bg-blue-50",
          },
        ].map((stat) => (
          <div key={stat.label} className="crm-shell rounded-2xl p-4">
            <div className="flex items-center gap-3">
              <div className={cn("p-2 rounded-xl", stat.bg)}>
                <stat.icon className={cn("h-5 w-5", stat.color)} />
              </div>
              <div>
                <div className={cn("text-lg font-bold", stat.color)}>{stat.value}</div>
                <div className="text-xs text-slate-500">{stat.label}</div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search recurring expenses…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white"
        >
          <option value="all">All Categories</option>
          {CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>{labelFromSnake(cat)}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Paused</option>
        </select>
        <Button variant="outline" size="sm" onClick={load}>
          <Filter className="h-4 w-4 mr-1" /> Refresh
        </Button>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex items-center gap-2 text-slate-500 text-sm p-6">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading recurring expenses…
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-slate-400">
          <Repeat className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p>No recurring expenses found</p>
          <Button size="sm" className="mt-3 bg-indigo-600 hover:bg-indigo-700 text-white" onClick={openNew}>
            <Plus className="h-4 w-4 mr-1" /> Add your first recurring expense
          </Button>
        </div>
      ) : (
        <div className="crm-shell rounded-2xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50">
                <th className="text-left p-3 font-medium text-slate-600">Name</th>
                <th className="text-left p-3 font-medium text-slate-600">Category</th>
                <th className="text-left p-3 font-medium text-slate-600">Amount</th>
                <th className="text-left p-3 font-medium text-slate-600">Frequency</th>
                <th className="text-left p-3 font-medium text-slate-600">Next Due</th>
                <th className="text-left p-3 font-medium text-slate-600">Status</th>
                <th className="text-right p-3 font-medium text-slate-600">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => {
                const due = getDueStatus(item.next_due_date);
                return (
                  <tr
                    key={item.id}
                    className={cn(
                      "border-b border-slate-50 hover:bg-slate-50/50 transition-colors",
                      due === "overdue" && "border-l-4 border-l-red-400 bg-red-50/30",
                      due === "due_soon" && "border-l-4 border-l-amber-400 bg-amber-50/20",
                    )}
                  >
                    <td className="p-3">
                      <div className="font-medium text-slate-800">{item.name}</div>
                      {item.description && (
                        <div className="text-xs text-slate-400 truncate max-w-xs">{item.description}</div>
                      )}
                    </td>
                    <td className="p-3">
                      <Badge className={cn("text-xs", CATEGORY_COLOR[item.category] || CATEGORY_COLOR.other)}>
                        {labelFromSnake(item.category)}
                      </Badge>
                    </td>
                    <td className="p-3 font-medium">
                      {item.currency} {Number(item.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="p-3 text-slate-600 capitalize">{item.frequency}</td>
                    <td className="p-3">
                      {item.next_due_date ? (
                        <span className={cn(
                          "text-sm",
                          due === "overdue" && "text-red-600 font-medium",
                          due === "due_soon" && "text-amber-600 font-medium",
                          due === "ok" && "text-slate-600",
                        )}>
                          {format(new Date(item.next_due_date), "dd MMM yyyy")}
                          {due === "overdue" && (
                            <span className="flex items-center gap-1 text-xs text-red-500 mt-0.5">
                              <AlertCircle className="h-3 w-3" /> Overdue
                            </span>
                          )}
                          {due === "due_soon" && (
                            <span className="flex items-center gap-1 text-xs text-amber-500 mt-0.5">
                              <AlertCircle className="h-3 w-3" /> Due soon
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-slate-400 text-xs">—</span>
                      )}
                    </td>
                    <td className="p-3">
                      {item.is_active ? (
                        <Badge className="bg-green-50 text-green-700 border-green-200 text-xs">Active</Badge>
                      ) : (
                        <Badge className="bg-slate-100 text-slate-500 border-slate-200 text-xs">Paused</Badge>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => toggleActive(item)}
                          title={item.is_active ? "Pause" : "Activate"}
                          className="text-slate-500 hover:text-indigo-600"
                        >
                          {item.is_active ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openEdit(item)}
                          className="text-slate-500 hover:text-indigo-600"
                        >
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => deleteItem(item)}
                          className="text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <h2 className="font-semibold text-slate-900 flex items-center gap-2">
                <Repeat className="h-5 w-5 text-indigo-600" />
                {editingId ? "Edit Recurring Expense" : "New Recurring Expense"}
              </h2>
              <Button size="sm" variant="ghost" onClick={() => setShowModal(false)}>✕</Button>
            </div>

            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
              <div>
                <Label className="text-sm font-medium">Name *</Label>
                <Input
                  value={form.name}
                  onChange={(e) => update("name", e.target.value)}
                  placeholder="e.g. Adobe Creative Cloud"
                  className="mt-1"
                />
              </div>

              <div>
                <Label className="text-sm font-medium">Description</Label>
                <Input
                  value={form.description}
                  onChange={(e) => update("description", e.target.value)}
                  placeholder="Optional description"
                  className="mt-1"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label className="text-sm font-medium">Amount *</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.amount}
                    onChange={(e) => update("amount", e.target.value)}
                    placeholder="0.00"
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label className="text-sm font-medium">Currency</Label>
                  <select
                    value={form.currency}
                    onChange={(e) => update("currency", e.target.value)}
                    className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2"
                  >
                    {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label className="text-sm font-medium">Frequency</Label>
                  <select
                    value={form.frequency}
                    onChange={(e) => update("frequency", e.target.value)}
                    className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2"
                  >
                    {FREQUENCIES.map((f) => (
                      <option key={f} value={f}>{labelFromSnake(f)}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label className="text-sm font-medium">Category</Label>
                  <select
                    value={form.category}
                    onChange={(e) => update("category", e.target.value)}
                    className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{labelFromSnake(cat)}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <Label className="text-sm font-medium">Payment Method</Label>
                <select
                  value={form.payment_method}
                  onChange={(e) => update("payment_method", e.target.value)}
                  className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2"
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm} value={pm}>{labelFromSnake(pm)}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label className="text-sm font-medium">Start Date *</Label>
                  <Input
                    type="date"
                    value={form.start_date}
                    onChange={(e) => update("start_date", e.target.value)}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label className="text-sm font-medium">End Date</Label>
                  <Input
                    type="date"
                    value={form.end_date}
                    onChange={(e) => update("end_date", e.target.value)}
                    className="mt-1"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.auto_create_payment}
                    onChange={(e) => update("auto_create_payment", e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-sm text-slate-700">Auto-create payment record</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.auto_create_claim}
                    onChange={(e) => update("auto_create_claim", e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-sm text-slate-700">Auto-create expense claim</span>
                </label>
              </div>

              <div>
                <Label className="text-sm font-medium">Notes</Label>
                <textarea
                  value={form.notes}
                  onChange={(e) => update("notes", e.target.value)}
                  rows={3}
                  className="mt-1 w-full text-sm border border-slate-200 rounded-lg px-3 py-2 resize-none"
                  placeholder="Additional notes…"
                />
              </div>
            </div>

            <div className="flex gap-3 p-5 border-t border-slate-100">
              <Button variant="outline" onClick={() => setShowModal(false)} className="flex-1">
                Cancel
              </Button>
              <Button
                onClick={submit}
                disabled={saving}
                className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                {saving ? (
                  <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Saving…</>
                ) : editingId ? (
                  "Update Expense"
                ) : (
                  "Create Expense"
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
