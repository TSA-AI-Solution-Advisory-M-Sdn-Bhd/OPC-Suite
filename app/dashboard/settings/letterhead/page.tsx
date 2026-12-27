"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import {
  ArrowLeft, Save, Loader2, Check, ImageIcon,
  Building2, MapPin, Phone, Mail, FileText, Eye,
} from "lucide-react";
import { invalidateCompanyInfoCache } from "@/hooks/useCompanyInfo";
import { CompanyLogoEditor } from "@/components/settings/CompanyLogoEditor";

interface LetterheadForm {
  company_name: string;
  company_logo_url: string | null;
  company_address: string;
  company_phone: string;
  company_email: string;
  company_registration: string;
  company_tax_id: string;
}

export default function LetterheadSettingsPage() {
  const supabase = createClient();
  const [form, setForm] = useState<LetterheadForm>({
    company_name: "", company_logo_url: null, company_address: "",
    company_phone: "", company_email: "", company_registration: "", company_tax_id: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setLoading(false); return; }
      const { data } = await supabase
        .from("user_profiles")
        .select("company_name, company_logo_url, company_address, company_phone, company_email, company_registration, company_tax_id")
        .eq("id", user.id)
        .single();
      if (data) {
        setForm({
          company_name: data.company_name || "",
          company_logo_url: data.company_logo_url || null,
          company_address: data.company_address || "",
          company_phone: data.company_phone || "",
          company_email: data.company_email || "",
          company_registration: data.company_registration || "",
          company_tax_id: data.company_tax_id || "",
        });
      }
      setLoading(false);
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSave() {
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Logo is managed by <CompanyLogoEditor /> and auto-saved on upload,
      // so we just persist the rest of the letterhead fields here. We still
      // include company_logo_url so an upsert with onConflict:"id" keeps the
      // row consistent without nulling a freshly uploaded logo.
      const { error } = await supabase.from("user_profiles").upsert({
        id: user.id,
        company_name: form.company_name || null,
        company_logo_url: form.company_logo_url,
        company_address: form.company_address || null,
        company_phone: form.company_phone || null,
        company_email: form.company_email || null,
        company_registration: form.company_registration || null,
        company_tax_id: form.company_tax_id || null,
        full_name: form.company_name || undefined,
      }, { onConflict: "id" });

      if (error) throw error;

      invalidateCompanyInfoCache();
      setSaved(true);
      toast.success("Letterhead saved");
      setTimeout(() => setSaved(false), 3000);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex items-center gap-3">
        <Link href="/dashboard/settings" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 transition-colors">
          <ArrowLeft className="w-4 h-4" /> Settings
        </Link>
      </div>

      <div className="crm-shell rounded-2xl p-5">
        <h1 className="crm-title text-2xl font-semibold text-slate-900">Company Letterhead</h1>
        <p className="mt-1 text-sm text-slate-500">This information appears on all your documents — payslips, invoices, sales orders, purchase orders, and emails.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        {/* Form */}
        <div className="lg:col-span-3 space-y-5">
          <CompanyLogoEditor
            initialUrl={form.company_logo_url}
            onSaved={(url) => setForm((p) => ({ ...p, company_logo_url: url }))}
          />

          {/* Company Info */}
          <Card>
            <CardHeader><CardTitle className="text-sm flex items-center gap-2"><Building2 className="w-4 h-4" /> Company Information</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>Company Name *</Label>
                <Input value={form.company_name} onChange={(e) => setForm((p) => ({ ...p, company_name: e.target.value }))} placeholder="Your Company Name" />
              </div>
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" /> Address</Label>
                <textarea
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 min-h-[70px] resize-none"
                  value={form.company_address}
                  onChange={(e) => setForm((p) => ({ ...p, company_address: e.target.value }))}
                  placeholder="Full company address"
                  rows={3}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" /> Phone</Label>
                  <Input value={form.company_phone} onChange={(e) => setForm((p) => ({ ...p, company_phone: e.target.value }))} placeholder="+60 12-345 6789" />
                </div>
                <div className="space-y-1.5">
                  <Label className="flex items-center gap-1.5"><Mail className="w-3.5 h-3.5" /> Email</Label>
                  <Input value={form.company_email} onChange={(e) => setForm((p) => ({ ...p, company_email: e.target.value }))} placeholder="info@company.com" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="flex items-center gap-1.5"><FileText className="w-3.5 h-3.5" /> Registration No.</Label>
                  <Input value={form.company_registration} onChange={(e) => setForm((p) => ({ ...p, company_registration: e.target.value }))} placeholder="e.g. 202301012345" />
                </div>
                <div className="space-y-1.5">
                  <Label className="flex items-center gap-1.5"><FileText className="w-3.5 h-3.5" /> Tax ID</Label>
                  <Input value={form.company_tax_id} onChange={(e) => setForm((p) => ({ ...p, company_tax_id: e.target.value }))} placeholder="e.g. C12345678900" />
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="flex gap-3">
            <Button onClick={handleSave} disabled={saving || !form.company_name.trim()}>
              {saving ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving…</>
              ) : saved ? (
                <><Check className="w-4 h-4 mr-2" /> Saved!</>
              ) : (
                <><Save className="w-4 h-4 mr-2" /> Save Letterhead</>
              )}
            </Button>
            <Button variant="outline" onClick={() => setShowPreview(!showPreview)}>
              <Eye className="w-4 h-4 mr-2" /> {showPreview ? "Hide Preview" : "Preview"}
            </Button>
          </div>
        </div>

        {/* Live Preview */}
        <div className="lg:col-span-2">
          <Card className={`sticky top-5 ${showPreview ? "" : "hidden lg:block"}`}>
            <CardHeader><CardTitle className="text-xs text-slate-500 uppercase tracking-widest">Letterhead Preview</CardTitle></CardHeader>
            <CardContent>
              <div className="border border-slate-200 rounded-lg p-4 bg-white shadow-inner text-[10px] leading-relaxed min-h-[280px]">
                {/* Header */}
                <div className="flex items-start gap-3 pb-3 mb-3 border-b border-slate-200">
                  {form.company_logo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={form.company_logo_url} alt="" className="h-10 max-w-[80px] object-contain" />
                  ) : (
                    <div className="w-10 h-10 rounded bg-slate-100 flex items-center justify-center">
                      <ImageIcon className="h-5 w-5 text-slate-300" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-900 text-xs truncate">{form.company_name || "Your Company Name"}</div>
                    {form.company_address && <div className="text-slate-500 mt-0.5 whitespace-pre-line truncate">{form.company_address}</div>}
                    {(form.company_phone || form.company_email) && (
                      <div className="text-slate-500 mt-0.5">{[form.company_phone, form.company_email].filter(Boolean).join(" | ")}</div>
                    )}
                    {form.company_registration && <div className="text-slate-400 mt-0.5">Reg: {form.company_registration}</div>}
                  </div>
                </div>

                {/* Fake document body */}
                <div className="space-y-2 text-slate-400">
                  <div className="flex justify-between"><span className="font-semibold text-slate-600">INVOICE</span><span>INV-2026-0001</span></div>
                  <div className="h-1.5 bg-slate-100 rounded w-3/4" />
                  <div className="h-1.5 bg-slate-100 rounded w-1/2" />
                  <div className="h-1.5 bg-slate-100 rounded w-full" />
                  <div className="h-1.5 bg-slate-100 rounded w-2/3" />
                  <div className="mt-4 pt-2 border-t border-slate-100 text-center text-slate-300">
                    Computer-generated document · {form.company_name || "Company"}{form.company_registration ? ` (${form.company_registration})` : ""}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
