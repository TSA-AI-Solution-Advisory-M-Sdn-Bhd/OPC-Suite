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
  ArrowLeft, Save, Loader2, Check,
  Building2, FileText, Calculator, StickyNote,
} from "lucide-react";
import { CompanyLogoEditor } from "@/components/settings/CompanyLogoEditor";

// Company info (name, address, phone, email, logo) is owned by the
// Letterhead settings page — DO NOT duplicate the editor here. We
// only show a read-only summary so the user can confirm what will
// render on the quotation PDF, and we link out to Letterhead for
// edits. The remaining fields below are quotation-specific.
interface QuotationSettings {
  default_terms: string;
  default_notes: string;
  default_tax_rate: number;
  default_currency: string;
}

interface LetterheadSnapshot {
  company_name: string;
  company_address: string;
  company_phone: string;
  company_email: string;
  company_logo_url: string;
}

const EMPTY_SETTINGS: QuotationSettings = {
  default_terms: "1. Payment is due within 30 days of the quotation date.\n2. Prices are valid for the period stated above.\n3. All prices are exclusive of applicable taxes unless stated otherwise.",
  default_notes: "Thank you for your business.",
  default_tax_rate: 0,
  default_currency: "MYR",
};

const EMPTY_LETTERHEAD: LetterheadSnapshot = {
  company_name: "",
  company_address: "",
  company_phone: "",
  company_email: "",
  company_logo_url: "",
};

export default function QuotationTemplateSettingsPage() {
  const supabase = createClient();
  const [form, setForm] = useState<QuotationSettings>(EMPTY_SETTINGS);
  const [letterhead, setLetterhead] = useState<LetterheadSnapshot>(EMPTY_LETTERHEAD);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setLoading(false); return; }

      const { data } = await supabase
        .from("user_profiles")
        .select("company_name, company_address, company_phone, company_email, company_logo_url, quotation_settings")
        .eq("id", user.id)
        .single();

      if (data) {
        const qs = (data.quotation_settings as Record<string, unknown>) ?? {};
        setLetterhead({
          company_name: data.company_name ?? "",
          company_address: data.company_address ?? "",
          company_phone: data.company_phone ?? "",
          company_email: data.company_email ?? "",
          company_logo_url: data.company_logo_url ?? "",
        });
        setForm({
          default_terms: (qs.default_terms as string) || EMPTY_SETTINGS.default_terms,
          default_notes: (qs.default_notes as string) || EMPTY_SETTINGS.default_notes,
          default_tax_rate: typeof qs.default_tax_rate === "number" ? qs.default_tax_rate : 0,
          default_currency: (qs.default_currency as string) || "MYR",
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

      // We persist only quotation-specific defaults here. Company
      // identity (name/address/phone/email/logo) is the Letterhead
      // page's job — see the read-only summary above. This avoids
      // the previous double-write where editing a quotation could
      // silently override letterhead values for invoices and POs.
      const { error } = await supabase.from("user_profiles").upsert(
        {
          id: user.id,
          quotation_settings: {
            default_terms: form.default_terms,
            default_notes: form.default_notes,
            default_tax_rate: form.default_tax_rate,
            default_currency: form.default_currency,
          },
        },
        { onConflict: "id" }
      );

      if (error) throw error;

      setSaved(true);
      toast.success("Quotation settings saved");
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
        <Link
          href="/dashboard/settings"
          className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Settings
        </Link>
      </div>

      <div className="crm-shell rounded-2xl p-5">
        <h1 className="crm-title text-2xl font-semibold text-slate-900">
          Quotation Template Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure defaults that appear on all your quotation documents and PDF exports.
        </p>
      </div>

      {/* Company Information — read-only mirror of Letterhead settings */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <Building2 className="w-4 h-4" /> Company Information
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-slate-400">
            Pulled from your{" "}
            <Link href="/dashboard/settings/letterhead" className="text-indigo-600 hover:underline">
              Letterhead settings
            </Link>
            . Edit it there to keep quotations, invoices, and purchase orders in sync.
          </p>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
            <div>
              <dt className="text-xs text-slate-400">Company Name</dt>
              <dd className="text-slate-700">{letterhead.company_name || <span className="text-slate-400">—</span>}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Phone</dt>
              <dd className="text-slate-700">{letterhead.company_phone || <span className="text-slate-400">—</span>}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Email</dt>
              <dd className="text-slate-700">{letterhead.company_email || <span className="text-slate-400">—</span>}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-slate-400">Address</dt>
              <dd className="text-slate-700 whitespace-pre-line">
                {letterhead.company_address || <span className="text-slate-400">—</span>}
              </dd>
            </div>
          </dl>
          <div>
            <Link href="/dashboard/settings/letterhead">
              <Button variant="outline" size="sm">Edit in Letterhead</Button>
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* Company Logo — editable inline. Auto-saves on upload so it stays in
          sync with the Letterhead page and instantly invalidates the shared
          useCompanyInfo cache used across the app. */}
      <CompanyLogoEditor
        initialUrl={letterhead.company_logo_url || null}
        onSaved={(url) =>
          setLetterhead((p) => ({ ...p, company_logo_url: url ?? "" }))
        }
        description="Shown on quotation, invoice, and purchase order PDFs. Updates apply everywhere immediately."
      />

      {/* Defaults */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <Calculator className="w-4 h-4" /> Defaults
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Default Tax Rate (%)</Label>
              <Input
                type="number"
                min={0}
                max={100}
                value={form.default_tax_rate}
                onChange={(e) =>
                  setForm((p) => ({ ...p, default_tax_rate: Number(e.target.value) }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Default Currency</Label>
              <select
                className="w-full border border-input bg-background rounded-md px-3 py-2 text-sm"
                value={form.default_currency}
                onChange={(e) =>
                  setForm((p) => ({ ...p, default_currency: e.target.value }))
                }
              >
                <option value="MYR">MYR</option>
                <option value="USD">USD</option>
                <option value="SGD">SGD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Terms & Notes */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <StickyNote className="w-4 h-4" /> Default Terms & Notes
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5" /> Default Terms & Conditions
            </Label>
            <textarea
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 min-h-[100px] resize-none"
              value={form.default_terms}
              onChange={(e) => setForm((p) => ({ ...p, default_terms: e.target.value }))}
              placeholder="Payment terms, warranties, etc."
              rows={4}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5">
              <StickyNote className="w-3.5 h-3.5" /> Default Notes
            </Label>
            <textarea
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 min-h-[60px] resize-none"
              value={form.default_notes}
              onChange={(e) => setForm((p) => ({ ...p, default_notes: e.target.value }))}
              placeholder="Thank you note or additional info…"
              rows={2}
            />
          </div>
        </CardContent>
      </Card>

      {/* Save */}
      <div className="flex gap-3 pb-8">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? (
            <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving…</>
          ) : saved ? (
            <><Check className="w-4 h-4 mr-2" /> Saved!</>
          ) : (
            <><Save className="w-4 h-4 mr-2" /> Save Settings</>
          )}
        </Button>
      </div>
    </div>
  );
}
