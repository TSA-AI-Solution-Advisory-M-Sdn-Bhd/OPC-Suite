"use client";

import { useState, useEffect, useCallback } from "react";
import { useCurrency } from "@/hooks/useCurrency";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, Plus, Trash2, Save, Send, Loader2,
  User, FileText, Package, Calculator, Search,
} from "lucide-react";

interface Contact {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
}

interface Product {
  id: string;
  name: string;
  price: number;
  description: string | null;
}

interface LineItem {
  id: string;
  description: string;
  quantity: number;
  unit_price: number;
  discount: number;
  product_id?: string;
}

interface QuotationFormData {
  title: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  contact_company: string;
  valid_until: string;
  currency: string;
  template: string;
  notes: string;
  terms: string;
  discount_type: "fixed" | "percentage";
  discount_value: number;
  tax_rate: number;
  project_id: string;
  service_job_id: string;
  items: LineItem[];
}

const EMPTY_ITEM: () => LineItem = () => ({
  id: crypto.randomUUID(),
  description: "",
  quantity: 1,
  unit_price: 0,
  discount: 0,
});

const EMPTY_FORM: QuotationFormData = {
  title: "",
  contact_name: "",
  contact_email: "",
  contact_phone: "",
  contact_company: "",
  valid_until: "",
  currency: "MYR",
  template: "default",
  notes: "",
  terms: "",
  discount_type: "fixed",
  discount_value: 0,
  tax_rate: 0,
  project_id: "",
  service_job_id: "",
  items: [EMPTY_ITEM()],
};

export function QuotationFormView({ quotationId }: { quotationId?: string }) {
  const router = useRouter();
  const defaultCurrency = useCurrency();
  const [form, setForm] = useState<QuotationFormData>(EMPTY_FORM);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [projectList, setProjectList] = useState<{ id: string; project_number: string; title: string }[]>([]);
  const [serviceJobList, setServiceJobList] = useState<{ id: string; title: string }[]>([]);
  const [contactSearch, setContactSearch] = useState("");
  const [showContactPicker, setShowContactPicker] = useState(false);
  const [productSearchIdx, setProductSearchIdx] = useState<number | null>(null);
  const [productSearch, setProductSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingData, setLoadingData] = useState(!!quotationId);

  const isEditing = !!quotationId;

  useEffect(() => {
    setForm((f) => ({ ...f, currency: defaultCurrency }));
  }, [defaultCurrency]);

  const fetchContacts = useCallback(async () => {
    try {
      const res = await fetch("/api/contacts");
      if (res.ok) {
        const json = await res.json();
        setContacts(json.data ?? json);
      }
    } catch { /* ignore */ }
  }, []);

  const fetchProducts = useCallback(async () => {
    try {
      const res = await fetch("/api/products");
      if (res.ok) {
        const json = await res.json();
        setProducts(json.data ?? json);
      }
    } catch { /* ignore */ }
  }, []);

  const loadQuotation = useCallback(async () => {
    if (!quotationId) return;
    setLoadingData(true);
    try {
      const res = await fetch(`/api/quotations/${quotationId}`);
      if (!res.ok) throw new Error("Failed to load quotation");
      const data = await res.json();
      setForm({
        title: data.title ?? "",
        contact_name: data.contact_name ?? "",
        contact_email: data.contact_email ?? "",
        contact_phone: data.contact_phone ?? "",
        contact_company: data.contact_company ?? "",
        valid_until: data.valid_until ?? "",
        currency: data.currency ?? defaultCurrency,
        template: data.template ?? "default",
        notes: data.notes ?? "",
        terms: data.terms ?? "",
        discount_type: data.discount_type ?? "fixed",
        discount_value: data.discount_value ?? 0,
        tax_rate: data.tax_rate ?? 0,
        project_id: data.project_id ?? "",
        service_job_id: data.service_job_id ?? "",
        items: data.items?.length
          ? data.items.map((item: LineItem) => ({ ...item, id: item.id || crypto.randomUUID() }))
          : [EMPTY_ITEM()],
      });
    } catch {
      toast.error("Failed to load quotation");
    } finally {
      setLoadingData(false);
    }
  }, [quotationId, defaultCurrency]);

  const fetchLinkedEntities = useCallback(async () => {
    try {
      const res1 = await fetch("/api/projects?status=active,planning&limit=200");
      if (res1.ok) { const json = await res1.json(); setProjectList(Array.isArray(json) ? json : (json.data ?? [])); }
    } catch { /* ignore */ }
    try {
      const res2 = await fetch("/api/service-jobs?status=draft,in_progress,scheduled");
      if (res2.ok) { const json = await res2.json(); setServiceJobList(json.jobs ?? []); }
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { fetchContacts(); fetchProducts(); fetchLinkedEntities(); }, [fetchContacts, fetchProducts, fetchLinkedEntities]);
  useEffect(() => { loadQuotation(); }, [loadQuotation]);

  function updateField<K extends keyof QuotationFormData>(field: K, value: QuotationFormData[K]) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function updateItem(idx: number, field: keyof LineItem, value: string | number) {
    setForm((f) => {
      const items = [...f.items];
      items[idx] = { ...items[idx], [field]: value };
      return { ...f, items };
    });
  }

  function addItem() {
    setForm((f) => ({ ...f, items: [...f.items, EMPTY_ITEM()] }));
  }

  function removeItem(idx: number) {
    setForm((f) => ({
      ...f,
      items: f.items.length > 1 ? f.items.filter((_, i) => i !== idx) : f.items,
    }));
  }

  function selectContact(contact: Contact) {
    setForm((f) => ({
      ...f,
      contact_name: contact.name,
      contact_email: contact.email ?? "",
      contact_phone: contact.phone ?? "",
      contact_company: contact.company ?? "",
    }));
    setShowContactPicker(false);
    setContactSearch("");
  }

  function selectProduct(idx: number, product: Product) {
    updateItem(idx, "description", product.name + (product.description ? ` — ${product.description}` : ""));
    updateItem(idx, "unit_price", product.price);
    setProductSearchIdx(null);
    setProductSearch("");
  }

  const itemSubtotal = (item: LineItem) =>
    item.quantity * item.unit_price * (1 - item.discount / 100);

  const subtotal = form.items.reduce((s, item) => s + itemSubtotal(item), 0);

  const discountAmount = form.discount_type === "percentage"
    ? subtotal * (form.discount_value / 100)
    : form.discount_value;

  const afterDiscount = Math.max(0, subtotal - discountAmount);
  const taxAmount = afterDiscount * (form.tax_rate / 100);
  const total = afterDiscount + taxAmount;

  async function save(sendAfterSave: boolean) {
    if (!form.title.trim()) { toast.error("Title is required"); return; }
    if (form.items.every((i) => !i.description.trim())) { toast.error("Add at least one line item"); return; }

    setSaving(true);
    try {
      const payload = {
        ...form,
        project_id: form.project_id || null,
        service_job_id: form.service_job_id || null,
        subtotal,
        discount_amount: discountAmount,
        tax_amount: taxAmount,
        total,
        send: sendAfterSave,
        items: form.items
          .filter((i) => i.description.trim())
          .map(({ id: _, ...rest }) => rest),
      };

      const url = isEditing ? `/api/quotations/${quotationId}` : "/api/quotations";
      const method = isEditing ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Failed to save" }));
        throw new Error(err.error || "Failed to save quotation");
      }

      const saved = await res.json();
      toast.success(sendAfterSave ? "Quotation sent" : "Quotation saved as draft");
      router.push(`/dashboard/quotations/${saved.id ?? quotationId}`);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  const filteredContacts = contacts.filter((c) =>
    c.name.toLowerCase().includes(contactSearch.toLowerCase()) ||
    (c.company ?? "").toLowerCase().includes(contactSearch.toLowerCase()) ||
    (c.email ?? "").toLowerCase().includes(contactSearch.toLowerCase())
  );

  const filteredProducts = products.filter((p) =>
    p.name.toLowerCase().includes(productSearch.toLowerCase())
  );

  if (loadingData) {
    return (
      <div className="flex items-center gap-2 text-slate-500 text-sm p-12 justify-center">
        <Loader2 className="h-5 w-5 animate-spin" /> Loading quotation…
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Link href="/dashboard/quotations">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-1" /> Back
          </Button>
        </Link>
        <div className="flex-1">
          <h1 className="text-2xl font-semibold text-slate-900">
            {isEditing ? "Edit Quotation" : "New Quotation"}
          </h1>
        </div>
      </div>

      {/* Client Info */}
      <Card className="rounded-2xl">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <User className="h-4 w-4 text-indigo-600" />
            Client Information
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowContactPicker(!showContactPicker)}
              className="border-dashed text-indigo-600 border-indigo-200 hover:bg-indigo-50"
            >
              <Search className="h-3.5 w-3.5 mr-1.5" />
              Select Existing Contact
            </Button>

            {showContactPicker && (
              <div className="absolute z-20 mt-2 w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-lg p-3 space-y-2">
                <Input
                  placeholder="Search contacts…"
                  value={contactSearch}
                  onChange={(e) => setContactSearch(e.target.value)}
                  className="text-sm"
                  autoFocus
                />
                <div className="max-h-48 overflow-y-auto space-y-1">
                  {filteredContacts.length === 0 ? (
                    <div className="text-xs text-slate-400 text-center py-3">No contacts found</div>
                  ) : (
                    filteredContacts.slice(0, 20).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => selectContact(c)}
                        className="w-full text-left p-2 rounded-lg hover:bg-indigo-50 transition-colors"
                      >
                        <div className="text-sm font-medium text-slate-800">{c.name}</div>
                        <div className="text-xs text-slate-400">
                          {[c.company, c.email].filter(Boolean).join(" · ")}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Contact Name *</Label>
              <Input
                value={form.contact_name}
                onChange={(e) => updateField("contact_name", e.target.value)}
                placeholder="John Doe"
              />
            </div>
            <div className="space-y-1">
              <Label>Email</Label>
              <Input
                type="email"
                value={form.contact_email}
                onChange={(e) => updateField("contact_email", e.target.value)}
                placeholder="john@example.com"
              />
            </div>
            <div className="space-y-1">
              <Label>Phone</Label>
              <Input
                value={form.contact_phone}
                onChange={(e) => updateField("contact_phone", e.target.value)}
                placeholder="+60 12 345 6789"
              />
            </div>
            <div className="space-y-1">
              <Label>Company</Label>
              <Input
                value={form.contact_company}
                onChange={(e) => updateField("contact_company", e.target.value)}
                placeholder="Acme Corp"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Quotation Details */}
      <Card className="rounded-2xl">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <FileText className="h-4 w-4 text-indigo-600" />
            Quotation Details
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1 sm:col-span-2">
              <Label>Title *</Label>
              <Input
                value={form.title}
                onChange={(e) => updateField("title", e.target.value)}
                placeholder="Website Development Proposal"
              />
            </div>
            <div className="space-y-1">
              <Label>Valid Until</Label>
              <Input
                type="date"
                value={form.valid_until}
                onChange={(e) => updateField("valid_until", e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Currency</Label>
              <select
                className="w-full border border-input bg-background rounded-md px-3 py-2 text-sm"
                value={form.currency}
                onChange={(e) => updateField("currency", e.target.value)}
              >
                <option value="MYR">MYR</option>
                <option value="USD">USD</option>
                <option value="SGD">SGD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>Template</Label>
              <select
                className="w-full border border-input bg-background rounded-md px-3 py-2 text-sm"
                value={form.template}
                onChange={(e) => updateField("template", e.target.value)}
              >
                <option value="default">Default</option>
                <option value="professional">Professional</option>
                <option value="minimal">Minimal</option>
              </select>
            </div>
          </div>
          <div className="space-y-1">
            <Label>Notes</Label>
            <textarea
              value={form.notes}
              onChange={(e) => updateField("notes", e.target.value)}
              rows={3}
              className="w-full text-sm border border-input bg-background rounded-md px-3 py-2 resize-none"
              placeholder="Additional notes for the client…"
            />
          </div>
          <div className="space-y-1">
            <Label>Terms & Conditions</Label>
            <textarea
              value={form.terms}
              onChange={(e) => updateField("terms", e.target.value)}
              rows={3}
              className="w-full text-sm border border-input bg-background rounded-md px-3 py-2 resize-none"
              placeholder="Payment terms, warranties, etc."
            />
          </div>
        </CardContent>
      </Card>

      {/* Project / Service Job Linking */}
      {(projectList.length > 0 || serviceJobList.length > 0) && (
        <Card className="rounded-2xl">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <FileText className="h-4 w-4 text-teal-600" />
              Linked To
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {projectList.length > 0 && (
              <div className="space-y-1">
                <Label>Project</Label>
                <select
                  className="w-full border border-input bg-background rounded-md px-3 py-2 text-sm"
                  value={form.project_id}
                  onChange={(e) => updateField("project_id", e.target.value)}
                >
                  <option value="">— None —</option>
                  {projectList.map((p) => (
                    <option key={p.id} value={p.id}>{p.project_number} — {p.title}</option>
                  ))}
                </select>
              </div>
            )}
            {serviceJobList.length > 0 && (
              <div className="space-y-1">
                <Label>Service Job</Label>
                <select
                  className="w-full border border-input bg-background rounded-md px-3 py-2 text-sm"
                  value={form.service_job_id}
                  onChange={(e) => updateField("service_job_id", e.target.value)}
                >
                  <option value="">— None —</option>
                  {serviceJobList.map((sj) => (
                    <option key={sj.id} value={sj.id}>{sj.title}</option>
                  ))}
                </select>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Line Items */}
      <Card className="rounded-2xl">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Package className="h-4 w-4 text-indigo-600" />
            Line Items
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="pb-2 pr-2 font-medium text-slate-500 min-w-[200px]">Description</th>
                  <th className="pb-2 px-2 font-medium text-slate-500 w-20">Qty</th>
                  <th className="pb-2 px-2 font-medium text-slate-500 w-28">Unit Price</th>
                  <th className="pb-2 px-2 font-medium text-slate-500 w-20">Disc %</th>
                  <th className="pb-2 px-2 font-medium text-slate-500 w-28 text-right">Subtotal</th>
                  <th className="pb-2 pl-2 w-10" />
                </tr>
              </thead>
              <tbody>
                {form.items.map((item, idx) => (
                  <tr key={item.id} className="border-b border-slate-50">
                    <td className="py-2 pr-2">
                      <div className="relative">
                        <Input
                          value={item.description}
                          onChange={(e) => updateItem(idx, "description", e.target.value)}
                          placeholder="Item description"
                          className="text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setProductSearchIdx(productSearchIdx === idx ? null : idx);
                            setProductSearch("");
                          }}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-600"
                          title="Select from products"
                        >
                          <Package className="h-3.5 w-3.5" />
                        </button>
                        {productSearchIdx === idx && (
                          <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lg p-3 space-y-2">
                            <Input
                              placeholder="Search products…"
                              value={productSearch}
                              onChange={(e) => setProductSearch(e.target.value)}
                              className="text-sm"
                              autoFocus
                            />
                            <div className="max-h-40 overflow-y-auto space-y-1">
                              {filteredProducts.length === 0 ? (
                                <div className="text-xs text-slate-400 text-center py-3">No products found</div>
                              ) : (
                                filteredProducts.slice(0, 15).map((p) => (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => selectProduct(idx, p)}
                                    className="w-full text-left p-2 rounded-lg hover:bg-indigo-50 transition-colors"
                                  >
                                    <div className="text-sm font-medium text-slate-800">{p.name}</div>
                                    <div className="text-xs text-slate-400">
                                      {form.currency} {Number(p.price).toFixed(2)}
                                    </div>
                                  </button>
                                ))
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-2">
                      <Input
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={(e) => updateItem(idx, "quantity", Number(e.target.value))}
                        className="text-sm text-center"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <Input
                        type="number"
                        min={0}
                        step={0.01}
                        value={item.unit_price}
                        onChange={(e) => updateItem(idx, "unit_price", Number(e.target.value))}
                        className="text-sm text-right"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={item.discount}
                        onChange={(e) => updateItem(idx, "discount", Number(e.target.value))}
                        className="text-sm text-center"
                      />
                    </td>
                    <td className="py-2 px-2 text-right font-mono text-slate-700">
                      {form.currency} {itemSubtotal(item).toFixed(2)}
                    </td>
                    <td className="py-2 pl-2">
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                        disabled={form.items.length <= 1}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Button type="button" variant="outline" size="sm" onClick={addItem} className="border-dashed">
            <Plus className="h-4 w-4 mr-1.5" /> Add Line Item
          </Button>
        </CardContent>
      </Card>

      {/* Summary */}
      <Card className="rounded-2xl">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Calculator className="h-4 w-4 text-indigo-600" />
            Summary
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Discount Type</Label>
              <select
                className="w-full border border-input bg-background rounded-md px-3 py-2 text-sm"
                value={form.discount_type}
                onChange={(e) => updateField("discount_type", e.target.value as "fixed" | "percentage")}
              >
                <option value="fixed">Fixed Amount</option>
                <option value="percentage">Percentage</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>Discount Value {form.discount_type === "percentage" ? "(%)" : `(${form.currency})`}</Label>
              <Input
                type="number"
                min={0}
                step={form.discount_type === "percentage" ? 1 : 0.01}
                value={form.discount_value}
                onChange={(e) => updateField("discount_value", Number(e.target.value))}
              />
            </div>
            <div className="space-y-1">
              <Label>Tax Rate (%)</Label>
              <Input
                type="number"
                min={0}
                max={100}
                value={form.tax_rate}
                onChange={(e) => updateField("tax_rate", Number(e.target.value))}
              />
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-2">
            <div className="flex justify-between text-sm text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono">{form.currency} {subtotal.toFixed(2)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-sm text-red-600">
                <span>Discount</span>
                <span className="font-mono">-{form.currency} {discountAmount.toFixed(2)}</span>
              </div>
            )}
            {taxAmount > 0 && (
              <div className="flex justify-between text-sm text-slate-600">
                <span>Tax ({form.tax_rate}%)</span>
                <span className="font-mono">{form.currency} {taxAmount.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-lg font-bold text-slate-900 pt-2 border-t border-slate-200">
              <span>Total</span>
              <span className="font-mono">{form.currency} {total.toFixed(2)}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Actions */}
      <div className="flex items-center gap-3 pb-8">
        <Button
          onClick={() => save(false)}
          disabled={saving}
          variant="outline"
          className="flex-1 sm:flex-none"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
          Save as Draft
        </Button>
        <Button
          onClick={() => save(true)}
          disabled={saving}
          className="flex-1 sm:flex-none bg-indigo-600 hover:bg-indigo-700 text-white"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Send className="h-4 w-4 mr-2" />}
          Send Quotation
        </Button>
      </div>
    </div>
  );
}
