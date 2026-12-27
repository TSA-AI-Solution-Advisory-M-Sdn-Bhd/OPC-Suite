"use client";

import { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Search, Plus, Building2, Phone, Mail, Edit2, Check, X, Trash2, Package } from "lucide-react";
import { CsvToolbar } from "@/components/ui/CsvToolbar";

interface SupplierProduct {
  id: string;
  product_id: string;
  products?: { id: string; name: string; sku: string | null } | null;
}

interface Supplier {
  id: string;
  name: string;
  code: string | null;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  country: string | null;
  currency: string;
  payment_terms: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  tax_id: string | null;
  website: string | null;
  bank_account: string | null;
  credit_limit: number | null;
  lead_time_days: number | null;
  category: string | null;
}

interface Props {
  initialSuppliers: Supplier[];
  products?: { id: string; name: string; sku: string | null }[];
}

const EMPTY_SUPPLIER = {
  name: "", code: "", contact_name: "", email: "", phone: "", address: "",
  country: "", currency: "MYR", payment_terms: "Net 30", notes: "",
  tax_id: "", website: "", bank_account: "", credit_limit: "", lead_time_days: "", category: "",
};

export function SuppliersView({ initialSuppliers, products = [] }: Props) {
  const [suppliers, setSuppliers] = useState(initialSuppliers);
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [newSupplier, setNewSupplier] = useState(EMPTY_SUPPLIER);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBuf, setEditBuf] = useState<Partial<Supplier>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [supplierProducts, setSupplierProducts] = useState<Record<string, SupplierProduct[]>>({});
  const [addingProduct, setAddingProduct] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!expandedId) return;
    if (supplierProducts[expandedId]) return;
    fetch(`/api/suppliers/${expandedId}/products`)
      .then((r) => r.json())
      .then((data) => setSupplierProducts((prev) => ({ ...prev, [expandedId]: Array.isArray(data) ? data : [] })))
      .catch(() => toast.error("Failed to load products"));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expandedId]);

  async function handleAddProduct(supplierId: string) {
    const product_id = addingProduct[supplierId];
    if (!product_id) return;
    const res = await fetch(`/api/suppliers/${supplierId}/products`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product_id }),
    });
    if (!res.ok) { toast.error("Failed to link product"); return; }
    const created = await res.json();
    setSupplierProducts((prev) => ({ ...prev, [supplierId]: [...(prev[supplierId] ?? []), created] }));
    setAddingProduct((prev) => ({ ...prev, [supplierId]: "" }));
    toast.success("Product linked");
  }

  async function handleRemoveProduct(supplierId: string, product_id: string) {
    const res = await fetch(`/api/suppliers/${supplierId}/products?product_id=${product_id}`, { method: "DELETE" });
    if (!res.ok) { toast.error("Failed"); return; }
    setSupplierProducts((prev) => ({
      ...prev,
      [supplierId]: (prev[supplierId] ?? []).filter((sp) => sp.product_id !== product_id),
    }));
    toast.success("Product unlinked");
  }

  const filtered = suppliers.filter(
    (s) =>
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.code?.toLowerCase().includes(search.toLowerCase()) ||
      s.contact_name?.toLowerCase().includes(search.toLowerCase()) ||
      s.email?.toLowerCase().includes(search.toLowerCase())
  );

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newSupplier.name.trim()) { toast.error("Supplier name required"); return; }
    setSaving(true);
    const res = await fetch("/api/suppliers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newSupplier),
    });
    setSaving(false);
    if (!res.ok) { toast.error("Failed to add supplier"); return; }
    const created = await res.json();
    setSuppliers((prev) => [created, ...prev]);
    setNewSupplier(EMPTY_SUPPLIER);
    setAddOpen(false);
    toast.success("Supplier added");
  }

  async function handleSave(id: string) {
    const res = await fetch(`/api/suppliers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editBuf),
    });
    if (!res.ok) { toast.error("Update failed"); return; }
    const updated = await res.json();
    setSuppliers((prev) => prev.map((s) => s.id === id ? { ...s, ...updated } : s));
    setEditingId(null);
    toast.success("Supplier updated");
  }

  async function handleToggle(id: string, isActive: boolean) {
    const res = await fetch(`/api/suppliers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !isActive }),
    });
    if (!res.ok) { toast.error("Update failed"); return; }
    setSuppliers((prev) => prev.map((s) => s.id === id ? { ...s, is_active: !isActive } : s));
    toast.success(!isActive ? "Supplier activated" : "Supplier deactivated");
  }

  const activeCount = suppliers.filter((s) => s.is_active).length;

  return (
    <div className="space-y-4">
      {/* KPI bar */}
      <div className="flex items-center gap-4 text-sm text-slate-600">
        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full bg-green-500" />
          <span><strong>{activeCount}</strong> active suppliers</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full bg-slate-300" />
          <span><strong>{suppliers.length - activeCount}</strong> inactive</span>
        </div>
      </div>

      {/* Filter + Add */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input placeholder="Search suppliers…" className="pl-9 rounded-xl"
            value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="ml-auto flex items-center gap-2">
          <CsvToolbar
            exportFilename="suppliers.csv"
            onExport={async () => suppliers.map((s) => ({
              name: s.name, code: s.code ?? "", email: s.email ?? "", phone: s.phone ?? "",
              currency: s.currency, payment_terms: s.payment_terms ?? "", country: s.country ?? "",
              category: s.category ?? "", website: s.website ?? "", tax_id: s.tax_id ?? "",
            }))}
            importUrl="/api/suppliers/import"
            onImportSuccess={() => window.location.reload()}
          />
          <Button size="sm" className="rounded-xl bg-emerald-600 hover:bg-emerald-700 gap-1"
            onClick={() => setAddOpen((p) => !p)}>
            <Plus className="h-4 w-4" />Add Supplier
          </Button>
        </div>
      </div>

      {/* Add form */}
      {addOpen && (
        <Card className="border-emerald-200 bg-emerald-50/40 rounded-xl">
          <CardContent className="p-4">
            <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <div className="col-span-2">
                <Label className="text-xs mb-1 block">Company Name *</Label>
                <Input value={newSupplier.name}
                  onChange={(e) => setNewSupplier((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Acme Supplies Sdn Bhd" className="rounded-xl" required />
              </div>
              <div>
                <Label className="text-xs mb-1 block">Code</Label>
                <Input value={newSupplier.code}
                  onChange={(e) => setNewSupplier((p) => ({ ...p, code: e.target.value }))}
                  placeholder="SUP-001" className="rounded-xl" />
              </div>
              <div>
                <Label className="text-xs mb-1 block">Category</Label>
                <Input value={newSupplier.category}
                  onChange={(e) => setNewSupplier((p) => ({ ...p, category: e.target.value }))}
                  placeholder="e.g. Raw Materials" className="rounded-xl" />
              </div>
              <div>
                <Label className="text-xs mb-1 block">Contact Person</Label>
                <Input value={newSupplier.contact_name}
                  onChange={(e) => setNewSupplier((p) => ({ ...p, contact_name: e.target.value }))}
                  placeholder="Name" className="rounded-xl" />
              </div>
              <div>
                <Label className="text-xs mb-1 block">Email</Label>
                <Input type="email" value={newSupplier.email}
                  onChange={(e) => setNewSupplier((p) => ({ ...p, email: e.target.value }))}
                  placeholder="vendor@company.com" className="rounded-xl" />
              </div>
              <div>
                <Label className="text-xs mb-1 block">Phone</Label>
                <Input value={newSupplier.phone}
                  onChange={(e) => setNewSupplier((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="+60 12-345 6789" className="rounded-xl" />
              </div>
              <div>
                <Label className="text-xs mb-1 block">Tax ID / SST Reg</Label>
                <Input value={newSupplier.tax_id}
                  onChange={(e) => setNewSupplier((p) => ({ ...p, tax_id: e.target.value }))}
                  placeholder="Company registration / tax ID" className="rounded-xl" />
              </div>
              <div>
                <Label className="text-xs mb-1 block">Website</Label>
                <Input value={newSupplier.website}
                  onChange={(e) => setNewSupplier((p) => ({ ...p, website: e.target.value }))}
                  placeholder="https://supplier.com" className="rounded-xl" />
              </div>
              <div>
                <Label className="text-xs mb-1 block">Country</Label>
                <Input value={newSupplier.country}
                  onChange={(e) => setNewSupplier((p) => ({ ...p, country: e.target.value }))}
                  placeholder="Malaysia" className="rounded-xl" />
              </div>
              <div>
                <Label className="text-xs mb-1 block">Currency</Label>
                <select className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                  value={newSupplier.currency}
                  onChange={(e) => setNewSupplier((p) => ({ ...p, currency: e.target.value }))}>
                  {["MYR","USD","SGD","CNY","EUR","GBP","JPY"].map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <Label className="text-xs mb-1 block">Payment Terms</Label>
                <select className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                  value={newSupplier.payment_terms}
                  onChange={(e) => setNewSupplier((p) => ({ ...p, payment_terms: e.target.value }))}>
                  {["Net 7","Net 15","Net 30","Net 45","Net 60","COD","Prepaid"].map((t) => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <Label className="text-xs mb-1 block">Credit Limit</Label>
                <Input type="number" min="0" step="0.01" value={newSupplier.credit_limit}
                  onChange={(e) => setNewSupplier((p) => ({ ...p, credit_limit: e.target.value }))}
                  placeholder="0.00" className="rounded-xl" />
              </div>
              <div>
                <Label className="text-xs mb-1 block">Lead Time (days)</Label>
                <Input type="number" min="0" value={newSupplier.lead_time_days}
                  onChange={(e) => setNewSupplier((p) => ({ ...p, lead_time_days: e.target.value }))}
                  placeholder="14" className="rounded-xl" />
              </div>
              <div className="col-span-2">
                <Label className="text-xs mb-1 block">Bank Account</Label>
                <Input value={newSupplier.bank_account}
                  onChange={(e) => setNewSupplier((p) => ({ ...p, bank_account: e.target.value }))}
                  placeholder="Bank name – Account number" className="rounded-xl" />
              </div>
              <div className="col-span-2 md:col-span-4">
                <Label className="text-xs mb-1 block">Address</Label>
                <Input value={newSupplier.address}
                  onChange={(e) => setNewSupplier((p) => ({ ...p, address: e.target.value }))}
                  placeholder="Full business address" className="rounded-xl" />
              </div>
              <div className="col-span-2 md:col-span-4 flex gap-2 justify-end">
                <Button type="button" variant="outline" size="sm" className="rounded-xl"
                  onClick={() => setAddOpen(false)}>Cancel</Button>
                <Button type="submit" size="sm" className="rounded-xl bg-emerald-600 hover:bg-emerald-700" disabled={saving}>
                  {saving ? "Saving…" : "Add Supplier"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Table */}
      <Card className="border-slate-200/80 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
              <tr>
                <th className="px-5 py-3 text-left">Supplier</th>
                <th className="px-5 py-3 text-left">Category</th>
                <th className="px-5 py-3 text-left">Contact</th>
                <th className="px-5 py-3 text-left">Email / Phone</th>
                <th className="px-5 py-3 text-left">Terms</th>
                <th className="px-5 py-3 text-center">Lead Time</th>
                <th className="px-5 py-3 text-center">Currency</th>
                <th className="px-5 py-3 text-center">Status</th>
                <th className="px-5 py-3 w-24" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-5 py-12 text-center text-slate-400 text-sm">
                    <Building2 className="h-8 w-8 mx-auto mb-2 opacity-25" />
                    No suppliers found
                  </td>
                </tr>
              )}
            </tbody>
            {filtered.map((s) => {
                const isEditing = editingId === s.id;
                return (
                  <tbody key={s.id} className="divide-y divide-slate-100">
                  <tr className={`transition-colors ${s.is_active ? "hover:bg-slate-50" : "bg-slate-50/60 opacity-75"}`}>
                    <td className="px-5 py-3">
                      {isEditing ? (
                        <Input value={editBuf.name ?? s.name}
                          onChange={(e) => setEditBuf((p) => ({ ...p, name: e.target.value }))}
                          className="h-8 text-sm rounded-lg" />
                      ) : (
                        <div>
                          <p className="font-semibold text-slate-900">{s.name}</p>
                          {s.code && <p className="text-xs text-slate-400">{s.code}</p>}
                          {s.country && <p className="text-xs text-slate-400">{s.country}</p>}
                          {s.website && <a href={s.website} target="_blank" rel="noopener noreferrer" className="text-xs text-indigo-500 hover:underline">{s.website}</a>}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3 text-slate-500 text-xs">{s.category ?? "—"}</td>
                    <td className="px-5 py-3 text-slate-600">
                      {isEditing ? (
                        <Input value={editBuf.contact_name ?? (s.contact_name ?? "")}
                          onChange={(e) => setEditBuf((p) => ({ ...p, contact_name: e.target.value }))}
                          className="h-8 text-sm rounded-lg" placeholder="Contact name" />
                      ) : (
                        <span className="flex items-center gap-1.5">
                          <Building2 className="h-3.5 w-3.5 text-slate-300 flex-shrink-0" />
                          {s.contact_name || "—"}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-slate-500 text-xs">
                      {isEditing ? (
                        <div className="space-y-1.5">
                          <Input value={editBuf.email ?? (s.email ?? "")}
                            onChange={(e) => setEditBuf((p) => ({ ...p, email: e.target.value }))}
                            className="h-7 text-xs rounded-lg" placeholder="Email" />
                          <Input value={editBuf.phone ?? (s.phone ?? "")}
                            onChange={(e) => setEditBuf((p) => ({ ...p, phone: e.target.value }))}
                            className="h-7 text-xs rounded-lg" placeholder="Phone" />
                        </div>
                      ) : (
                        <div>
                          {s.email && <p className="flex items-center gap-1"><Mail className="h-3 w-3" />{s.email}</p>}
                          {s.phone && <p className="flex items-center gap-1 mt-0.5"><Phone className="h-3 w-3" />{s.phone}</p>}
                          {!s.email && !s.phone && "—"}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      {isEditing ? (
                        <select className="h-8 w-28 rounded-lg border border-input bg-background px-2 text-xs"
                          value={editBuf.payment_terms ?? (s.payment_terms ?? "Net 30")}
                          onChange={(e) => setEditBuf((p) => ({ ...p, payment_terms: e.target.value }))}>
                          {["Net 7","Net 15","Net 30","Net 45","Net 60","COD","Prepaid"].map((t) => <option key={t}>{t}</option>)}
                        </select>
                      ) : (
                        <span className="text-xs text-slate-600 bg-slate-100 rounded px-2 py-0.5">{s.payment_terms || "—"}</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-center text-xs text-slate-500">
                      {s.lead_time_days != null ? `${s.lead_time_days}d` : "—"}
                    </td>
                    <td className="px-5 py-3 text-center">
                      <span className="text-xs font-medium text-slate-600">{s.currency}</span>
                    </td>
                    <td className="px-5 py-3 text-center">
                      <Badge className={`text-xs cursor-pointer select-none ${s.is_active ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}
                        onClick={() => handleToggle(s.id, s.is_active)}>
                        {s.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-1">
                        {isEditing ? (
                          <>
                            <Button size="icon" variant="ghost" className="h-7 w-7 text-green-600 hover:bg-green-50 rounded-lg"
                              onClick={() => handleSave(s.id)}>
                              <Check className="h-3.5 w-3.5" />
                            </Button>
                            <Button size="icon" variant="ghost" className="h-7 w-7 text-slate-400 rounded-lg"
                              onClick={() => setEditingId(null)}>
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button size="icon" variant="ghost"
                              className="h-7 w-7 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg"
                              title="Products Supplied"
                              onClick={() => setExpandedId((prev) => prev === s.id ? null : s.id)}>
                              <Package className="h-3.5 w-3.5" />
                            </Button>
                            <Button size="icon" variant="ghost"
                              className="h-7 w-7 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg"
                              onClick={() => { setEditingId(s.id); setEditBuf({}); }}>
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>
                            <Button size="icon" variant="ghost"
                              className="h-7 w-7 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                              onClick={async () => {
                                if (!confirm(`Delete ${s.name}?`)) return;
                                const res = await fetch(`/api/suppliers/${s.id}`, { method: "DELETE" });
                                if (!res.ok) { toast.error("Delete failed"); return; }
                                setSuppliers((prev) => prev.filter((x) => x.id !== s.id));
                                toast.success("Supplier deleted");
                              }}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                  {/* Products Supplied panel */}
                  {expandedId === s.id && (
                    <tr>
                      <td colSpan={9} className="px-5 py-3 bg-emerald-50/60 border-t border-emerald-100">
                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                            <Package className="h-3.5 w-3.5" />
                            Products Supplied by {s.name}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {(supplierProducts[s.id] ?? []).map((sp) => (
                              <Badge key={sp.id} className="bg-white border border-emerald-200 text-slate-700 gap-1.5 pr-1.5">
                                {sp.products?.name ?? sp.product_id}
                                {sp.products?.sku && <span className="text-slate-400">({sp.products.sku})</span>}
                                <button
                                  onClick={() => handleRemoveProduct(s.id, sp.product_id)}
                                  className="text-slate-400 hover:text-red-500 ml-0.5"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </Badge>
                            ))}
                            {(supplierProducts[s.id] ?? []).length === 0 && (
                              <span className="text-xs text-slate-400 italic">No products linked yet</span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-2">
                            <select
                              className="rounded-lg border border-emerald-200 bg-white px-2 py-1 text-xs text-slate-700 focus:outline-none"
                              value={addingProduct[s.id] ?? ""}
                              onChange={(e) => setAddingProduct((prev) => ({ ...prev, [s.id]: e.target.value }))}
                            >
                              <option value="">Select product to link…</option>
                              {products
                                .filter((p) => !(supplierProducts[s.id] ?? []).some((sp) => sp.product_id === p.id))
                                .map((p) => <option key={p.id} value={p.id}>{p.name}{p.sku ? ` (${p.sku})` : ""}</option>)
                              }
                            </select>
                            <Button size="sm" variant="outline" className="h-7 rounded-lg text-xs border-emerald-200 hover:bg-emerald-100"
                              onClick={() => handleAddProduct(s.id)} disabled={!addingProduct[s.id]}>
                              <Plus className="h-3 w-3 mr-1" />Link
                            </Button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                  </tbody>
                );
              })}
          </table>
        </div>
      </Card>
    </div>
  );
}
