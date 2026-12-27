"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import Link from "next/link";
import { Plus, Loader2, Trash2, ChevronDown, ChevronRight } from "lucide-react";

interface CostItem {
  id: string;
  category: string;
  description: string;
  estimated_amount: number;
  actual_amount: number;
  suppliers: { name: string } | null;
  purchase_orders: { po_number: string; status: string; total: number } | null;
}

interface CostingSummary {
  planned: Record<string, number>;
  total_planned: number;
  actual_payments_out: number;
  actual_claims: number;
  actual_purchases: number;
  actual_cost_items: number;
  journal_expenses: number;
  total_actual: number;
  revenue: number;
  profit: number;
  budget_variance: number;
  total_hours: number;
  billable_hours: number;
  payments: { id: string; amount: number; direction: string; description: string; payment_date: string }[];
  claims: { id: string; claim_number: string; title: string; amount_claimed: number; status: string }[];
  purchase_orders: { id: string; po_number: string; total: number; status: string; suppliers: { name: string } | null; purchase_order_items: { description: string; qty: number; unit_price: number; inventory_items: { name: string; average_cost: number } | null }[] }[];
  journal_lines: { id: string; debit: number; credit: number; description: string; accounts: { code: string; name: string; type: string } | null }[];
  service_jobs?: { id: string; title: string; status: string; service_type: string }[];
  quotations?: { id: string; quotation_number: string; title: string; total: number; status: string }[];
  tax_invoices?: { id: string; invoice_number: string; total_payable: number; govt_status: string }[];
}

const CATEGORIES = ["labor", "material", "equipment", "subcontractor", "travel", "software", "overhead", "other"] as const;
const CAT_LABELS: Record<string, string> = { labor: "Labor", material: "Material", equipment: "Equipment", subcontractor: "Subcontractor", travel: "Travel", software: "Software", overhead: "Overhead", other: "Other" };

const fmt = (n: number) => new Intl.NumberFormat("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

export function ProjectCostingTab({ projectId }: { projectId: string }) {
  const [costItems, setCostItems] = useState<CostItem[]>([]);
  const [summary, setSummary] = useState<CostingSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [expandedPO, setExpandedPO] = useState<string | null>(null);
  const [feedFilter, setFeedFilter] = useState<"all" | "payments" | "purchases" | "claims" | "journals">("all");
  const [form, setForm] = useState({ category: "other", description: "", estimated_amount: "", actual_amount: "0" });

  const load = useCallback(async () => {
    const [itemsRes, costingRes] = await Promise.all([
      fetch(`/api/projects/${projectId}/cost-items`),
      fetch(`/api/projects/${projectId}/costing`),
    ]);
    if (itemsRes.ok) setCostItems(await itemsRes.json());
    if (costingRes.ok) setSummary(await costingRes.json());
    setLoading(false);
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  async function addCostItem(e: React.FormEvent) {
    e.preventDefault();
    if (!form.description.trim()) { toast.error("Description required"); return; }
    const res = await fetch(`/api/projects/${projectId}/cost-items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        estimated_amount: Number(form.estimated_amount) || 0,
        actual_amount: Number(form.actual_amount) || 0,
        sort_order: costItems.length,
      }),
    });
    if (!res.ok) { toast.error("Failed"); return; }
    setAdding(false);
    setForm({ category: "other", description: "", estimated_amount: "", actual_amount: "0" });
    load();
    toast.success("Cost item added");
  }

  async function deleteCostItem(id: string) {
    const res = await fetch(`/api/projects/${projectId}/cost-items?cost_item_id=${id}`, { method: "DELETE" });
    if (!res.ok) { toast.error("Failed"); return; }
    load();
    toast.success("Deleted");
  }

  if (loading) return <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading costing…</div>;

  const s = summary;

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      {s && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Card className="rounded-xl"><CardContent className="p-4">
            <p className="text-xs text-slate-500">Budget (Planned)</p>
            <p className="text-lg font-semibold text-slate-900">RM {fmt(s.total_planned)}</p>
          </CardContent></Card>
          <Card className="rounded-xl"><CardContent className="p-4">
            <p className="text-xs text-slate-500">Total Spent</p>
            <p className="text-lg font-semibold text-orange-600">RM {fmt(s.total_actual)}</p>
          </CardContent></Card>
          <Card className="rounded-xl"><CardContent className="p-4">
            <p className="text-xs text-slate-500">Variance</p>
            <p className={`text-lg font-semibold ${s.budget_variance >= 0 ? "text-green-600" : "text-red-600"}`}>
              {s.budget_variance >= 0 ? "+" : ""}RM {fmt(s.budget_variance)}
            </p>
          </CardContent></Card>
          <Card className="rounded-xl"><CardContent className="p-4">
            <p className="text-xs text-slate-500">Profit</p>
            <p className={`text-lg font-semibold ${s.profit >= 0 ? "text-green-600" : "text-red-600"}`}>
              RM {fmt(s.profit)}
            </p>
          </CardContent></Card>
        </div>
      )}

      {/* Planned Cost Breakdown */}
      <Card className="rounded-xl">
        <CardContent className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-medium text-slate-700">Planned Cost Breakdown</h3>
            <Button size="sm" variant="outline" onClick={() => setAdding(!adding)}>
              <Plus className="h-3.5 w-3.5 mr-1" /> Add Cost Item
            </Button>
          </div>

          {adding && (
            <form onSubmit={addCostItem} className="mb-4 p-3 rounded-lg bg-slate-50 border space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-500">Category</label>
                  <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm">
                    {CATEGORIES.map((c) => <option key={c} value={c}>{CAT_LABELS[c]}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-500">Description *</label>
                  <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-500">Estimated Amount</label>
                  <Input type="number" value={form.estimated_amount} onChange={(e) => setForm({ ...form, estimated_amount: e.target.value })} className="mt-1" />
                </div>
                <div>
                  <label className="text-xs text-slate-500">Actual Amount</label>
                  <Input type="number" value={form.actual_amount} onChange={(e) => setForm({ ...form, actual_amount: e.target.value })} className="mt-1" />
                </div>
              </div>
              <div className="flex gap-2">
                <Button type="submit" size="sm">Save</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
              </div>
            </form>
          )}

          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-slate-500">
                <th className="p-2">Category</th><th className="p-2">Description</th><th className="p-2 text-right">Planned</th>
                <th className="p-2 text-right">Actual</th><th className="p-2 text-right">Variance</th><th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {costItems.map((ci) => {
                const variance = Number(ci.estimated_amount) - Number(ci.actual_amount);
                const overBudget = variance < 0 && Math.abs(variance) > Number(ci.estimated_amount) * 0.1;
                return (
                  <tr key={ci.id} className="border-b last:border-0 hover:bg-slate-50">
                    <td className="p-2"><Badge variant="secondary" className="text-[10px] capitalize">{CAT_LABELS[ci.category] || ci.category}</Badge></td>
                    <td className="p-2 text-slate-700">{ci.description}
                      {ci.suppliers && <span className="text-xs text-slate-400 ml-1">({ci.suppliers.name})</span>}
                    </td>
                    <td className="p-2 text-right font-mono text-slate-700">{fmt(Number(ci.estimated_amount))}</td>
                    <td className="p-2 text-right font-mono text-slate-700">{fmt(Number(ci.actual_amount))}</td>
                    <td className={`p-2 text-right font-mono ${overBudget ? "text-red-600 font-semibold" : variance >= 0 ? "text-green-600" : "text-red-500"}`}>
                      {variance >= 0 ? "+" : ""}{fmt(variance)}
                    </td>
                    <td className="p-2">
                      <button onClick={() => deleteCostItem(ci.id)} className="text-slate-300 hover:text-red-500">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {costItems.length === 0 && (
                <tr><td colSpan={6} className="p-4 text-center text-slate-400">No planned cost items</td></tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Linked Entities */}
      {s && ((s.service_jobs?.length ?? 0) > 0 || (s.quotations?.length ?? 0) > 0 || (s.tax_invoices?.length ?? 0) > 0) && (
        <Card className="rounded-xl">
          <CardContent className="p-5 space-y-3">
            <h3 className="text-sm font-medium text-slate-700">Linked Documents</h3>
            {(s.service_jobs?.length ?? 0) > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-slate-500 font-medium">Service Jobs</p>
                {s.service_jobs!.map((sj) => (
                  <div key={sj.id} className="flex items-center justify-between p-2.5 rounded-lg border hover:bg-slate-50 text-sm">
                    <div className="flex items-center gap-2">
                      <Badge className="text-[10px] bg-cyan-100 text-cyan-700">SJ</Badge>
                      <Link href={`/dashboard/service-planning/${sj.id}`} className="text-indigo-600 hover:underline">{sj.title}</Link>
                      <Badge variant="secondary" className="text-[9px] capitalize">{sj.status?.replace("_", " ")}</Badge>
                    </div>
                    <span className="text-xs text-slate-500 capitalize">{sj.service_type}</span>
                  </div>
                ))}
              </div>
            )}
            {(s.quotations?.length ?? 0) > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-slate-500 font-medium">Quotations</p>
                {s.quotations!.map((qt) => (
                  <div key={qt.id} className="flex items-center justify-between p-2.5 rounded-lg border hover:bg-slate-50 text-sm">
                    <div className="flex items-center gap-2">
                      <Badge className="text-[10px] bg-amber-100 text-amber-700">QT</Badge>
                      <Link href={`/dashboard/quotations/${qt.id}`} className="text-indigo-600 hover:underline">{qt.quotation_number}</Link>
                      <span className="text-slate-600">{qt.title}</span>
                      <Badge variant="secondary" className="text-[9px] capitalize">{qt.status}</Badge>
                    </div>
                    <span className="font-mono font-medium text-slate-800">RM {fmt(Number(qt.total))}</span>
                  </div>
                ))}
              </div>
            )}
            {(s.tax_invoices?.length ?? 0) > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-slate-500 font-medium">Tax Invoices</p>
                {s.tax_invoices!.map((ti) => (
                  <div key={ti.id} className="flex items-center justify-between p-2.5 rounded-lg border hover:bg-slate-50 text-sm">
                    <div className="flex items-center gap-2">
                      <Badge className="text-[10px] bg-green-100 text-green-700">TI</Badge>
                      <Link href={`/dashboard/tax-compliance/einvoice/${ti.id}`} className="text-indigo-600 hover:underline">{ti.invoice_number}</Link>
                      <Badge variant="secondary" className="text-[9px] capitalize">{ti.govt_status}</Badge>
                    </div>
                    <span className="font-mono font-medium text-slate-800">RM {fmt(Number(ti.total_payable))}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Linked Financial Records */}
      {s && (
        <Card className="rounded-xl">
          <CardContent className="p-5">
            <h3 className="text-sm font-medium text-slate-700 mb-3">Linked Financial Records</h3>
            <div className="flex gap-1 mb-3 overflow-x-auto">
              {(["all", "payments", "purchases", "claims", "journals"] as const).map((f) => (
                <Button key={f} size="sm" variant={feedFilter === f ? "default" : "outline"} className="text-xs capitalize"
                  onClick={() => setFeedFilter(f)}>
                  {f === "all" ? "All" : f} ({f === "all"
                    ? (s.payments.length + s.purchase_orders.length + s.claims.length + s.journal_lines.length)
                    : f === "payments" ? s.payments.length
                    : f === "purchases" ? s.purchase_orders.length
                    : f === "claims" ? s.claims.length
                    : s.journal_lines.length
                  })
                </Button>
              ))}
            </div>

            <div className="space-y-2">
              {/* Payments */}
              {(feedFilter === "all" || feedFilter === "payments") && s.payments.map((p) => (
                <div key={`pay-${p.id}`} className="flex items-center justify-between p-2.5 rounded-lg border hover:bg-slate-50 text-sm">
                  <div className="flex items-center gap-3">
                    <Badge className={`text-[10px] ${p.direction === "inbound" ? "bg-green-100 text-green-700" : "bg-orange-100 text-orange-700"}`}>
                      {p.direction === "inbound" ? "Income" : "Payout"}
                    </Badge>
                    <span className="text-slate-700">{p.description || "Payment"}</span>
                    <span className="text-xs text-slate-400">{p.payment_date}</span>
                  </div>
                  <span className="font-mono font-medium text-slate-800">RM {fmt(Number(p.amount))}</span>
                </div>
              ))}

              {/* Purchase Orders */}
              {(feedFilter === "all" || feedFilter === "purchases") && s.purchase_orders.map((po) => (
                <div key={`po-${po.id}`} className="rounded-lg border hover:bg-slate-50">
                  <div className="flex items-center justify-between p-2.5 text-sm cursor-pointer"
                    onClick={() => setExpandedPO(expandedPO === po.id ? null : po.id)}>
                    <div className="flex items-center gap-3">
                      <Badge className="text-[10px] bg-blue-100 text-blue-700">PO</Badge>
                      <Link href={`/dashboard/purchases/${po.id}`} className="text-indigo-600 hover:underline" onClick={(e) => e.stopPropagation()}>
                        {po.po_number}
                      </Link>
                      {po.suppliers && <span className="text-xs text-slate-400">{po.suppliers.name}</span>}
                      <Badge variant="secondary" className="text-[9px] capitalize">{po.status}</Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-medium text-slate-800">RM {fmt(Number(po.total))}</span>
                      {expandedPO === po.id ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
                    </div>
                  </div>
                  {expandedPO === po.id && po.purchase_order_items?.length > 0 && (
                    <div className="px-4 pb-3 border-t">
                      <table className="w-full text-xs mt-2">
                        <thead>
                          <tr className="text-left text-slate-500">
                            <th className="py-1">Item</th><th className="py-1 text-right">Qty</th>
                            <th className="py-1 text-right">Unit Price</th><th className="py-1 text-right">WAC</th>
                          </tr>
                        </thead>
                        <tbody>
                          {po.purchase_order_items.map((item, i) => (
                            <tr key={i} className="border-t border-dashed">
                              <td className="py-1 text-slate-700">{item.description || item.inventory_items?.name || "—"}</td>
                              <td className="py-1 text-right">{item.qty}</td>
                              <td className="py-1 text-right font-mono">{fmt(Number(item.unit_price))}</td>
                              <td className="py-1 text-right font-mono text-indigo-600">
                                {item.inventory_items?.average_cost ? fmt(Number(item.inventory_items.average_cost)) : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}

              {/* Claims */}
              {(feedFilter === "all" || feedFilter === "claims") && s.claims.map((c) => (
                <div key={`clm-${c.id}`} className="flex items-center justify-between p-2.5 rounded-lg border hover:bg-slate-50 text-sm">
                  <div className="flex items-center gap-3">
                    <Badge className="text-[10px] bg-purple-100 text-purple-700">Claim</Badge>
                    <Link href={`/dashboard/expense-claims/${c.id}`} className="text-indigo-600 hover:underline">{c.claim_number}</Link>
                    <span className="text-slate-600">{c.title}</span>
                  </div>
                  <span className="font-mono font-medium text-slate-800">RM {fmt(Number(c.amount_claimed))}</span>
                </div>
              ))}

              {/* Journal Lines */}
              {(feedFilter === "all" || feedFilter === "journals") && s.journal_lines.map((j) => (
                <div key={`jnl-${j.id}`} className="flex items-center justify-between p-2.5 rounded-lg border hover:bg-slate-50 text-sm">
                  <div className="flex items-center gap-3">
                    <Badge className="text-[10px] bg-slate-200 text-slate-700">Journal</Badge>
                    <span className="text-slate-600">{j.description || (j.accounts as { name?: string } | null)?.name || "Entry"}</span>
                    {j.accounts && <span className="text-[10px] text-slate-400">{(j.accounts as { code: string }).code}</span>}
                  </div>
                  <span className="font-mono font-medium text-slate-800">
                    {Number(j.debit) > 0 ? `DR ${fmt(Number(j.debit))}` : `CR ${fmt(Number(j.credit))}`}
                  </span>
                </div>
              ))}

              {s.payments.length === 0 && s.purchase_orders.length === 0 && s.claims.length === 0 && s.journal_lines.length === 0 && (
                <p className="text-center text-slate-400 py-6">No linked financial records yet</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
