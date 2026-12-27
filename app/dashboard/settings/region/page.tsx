"use client";

/**
 * Region & Localization settings — single source of truth for everything that
 * varies by where the user lives:
 *   - Locale (BCP-47 tag) → drives number/date/UI language
 *   - Timezone (IANA) → drives every "when" in the app
 *   - Fiscal year start → drives financial reports + tax periods
 *   - Tax-inclusive pricing → drives quote/invoice UX (EU/JP/AU convention)
 *   - Business type → drives default module set
 *
 * Saving here writes a single PATCH to user_profiles. Downstream code reads
 * these fields and adapts formatters / cron triggers / report periods.
 */

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import Link from "next/link";
import { ArrowLeft, Loader2, Globe, Clock, CalendarDays, Building2, Receipt } from "lucide-react";
import { LOCALES, COMMON_TIMEZONES, FISCAL_YEAR_PRESETS } from "@/lib/constants/locales";
import { formatMoney, formatNumber } from "@/lib/format/money";
import { formatDate, formatDateTime } from "@/lib/format/date";

const BUSINESS_TYPES = [
  { value: "service", label: "Service / Consulting", desc: "Hourly or project-based work — coaching, agency, freelance" },
  { value: "product", label: "Product / Physical Goods", desc: "Sells inventory, ships orders" },
  { value: "digital", label: "Digital / SaaS", desc: "Software, courses, digital downloads — no inventory" },
  { value: "retail", label: "Retail / E-commerce", desc: "Storefront or e-commerce with inventory and sales" },
  { value: "hybrid", label: "Hybrid", desc: "Mix of services + products" },
] as const;

const EMPLOYEE_SIZES = [
  { value: "solo", label: "Just me", desc: "Solo founder — no team" },
  { value: "contractors", label: "Me + contractors", desc: "Use freelancers, no payroll" },
  { value: "small_team", label: "Small team", desc: "2–10 employees on payroll" },
  { value: "mid_team", label: "Larger team", desc: "10+ employees" },
] as const;

interface RegionState {
  locale: string;
  timezone: string;
  fiscal_year_start_month: number;
  tax_inclusive_pricing: boolean;
  business_type: string | null;
  employee_size: string | null;
}

export default function RegionSettingsPage() {
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [state, setState] = useState<RegionState>({
    locale: "en-US",
    timezone: "UTC",
    fiscal_year_start_month: 1,
    tax_inclusive_pricing: false,
    business_type: null,
    employee_size: null,
  });
  const [defaultCurrency, setDefaultCurrency] = useState("USD");

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("user_profiles")
        .select(
          "locale, timezone, fiscal_year_start_month, tax_inclusive_pricing, business_type, employee_size, default_currency"
        )
        .eq("id", user.id)
        .maybeSingle();

      if (data) {
        setState({
          locale: data.locale ?? "en-US",
          timezone: data.timezone ?? "UTC",
          fiscal_year_start_month: data.fiscal_year_start_month ?? 1,
          tax_inclusive_pricing: data.tax_inclusive_pricing ?? false,
          business_type: data.business_type,
          employee_size: data.employee_size,
        });
        setDefaultCurrency(data.default_currency ?? "USD");
      } else {
        // Best-effort autodetect from the browser the first time around
        try {
          const browserLocale = Intl.DateTimeFormat().resolvedOptions().locale;
          const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
          setState((s) => ({ ...s, locale: browserLocale, timezone: browserTz || "UTC" }));
        } catch { /* ignore */ }
      }
      setLoading(false);
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save() {
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }
    const { error } = await supabase
      .from("user_profiles")
      .update({
        locale: state.locale,
        timezone: state.timezone,
        fiscal_year_start_month: state.fiscal_year_start_month,
        tax_inclusive_pricing: state.tax_inclusive_pricing,
        business_type: state.business_type,
        employee_size: state.employee_size,
      })
      .eq("id", user.id);
    setSaving(false);
    if (error) { toast.error(`Save failed: ${error.message}`); return; }
    toast.success("Region settings saved");
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-slate-500 text-sm p-6">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading…
      </div>
    );
  }

  // Live preview of how numbers + dates will render under the chosen locale
  const sampleNumber = 1234567.89;
  const sampleDate = new Date();

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex items-center gap-3">
        <Link href="/dashboard/settings" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 transition-colors">
          <ArrowLeft className="w-4 h-4" />
          Settings
        </Link>
      </div>

      <div className="crm-shell rounded-2xl p-5">
        <h1 className="crm-title text-2xl font-semibold text-slate-900 flex items-center gap-2">
          <Globe className="h-5 w-5 text-indigo-600" />
          Region & Localization
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Tell us where you operate. Every date, number, currency, and report period adapts to your region.
        </p>
      </div>

      {/* Live preview banner */}
      <div className="rounded-2xl border border-indigo-200/60 bg-indigo-50/50 p-4">
        <p className="text-xs uppercase tracking-wide text-indigo-700 font-semibold">Live preview</p>
        <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <div>
            <p className="text-slate-500 text-xs">Number</p>
            <p className="font-mono text-slate-900">{formatNumber(sampleNumber, { locale: state.locale })}</p>
          </div>
          <div>
            <p className="text-slate-500 text-xs">Currency</p>
            <p className="font-mono text-slate-900">{formatMoney(sampleNumber, { locale: state.locale, currency: defaultCurrency })}</p>
          </div>
          <div>
            <p className="text-slate-500 text-xs">Date / time</p>
            <p className="font-mono text-slate-900">{formatDateTime(sampleDate, { locale: state.locale, timezone: state.timezone })}</p>
          </div>
        </div>
      </div>

      {/* Locale */}
      <Card className="border-slate-200/80 rounded-2xl">
        <CardHeader className="pb-2 px-5">
          <CardTitle className="text-sm text-slate-700 flex items-center gap-2">
            <Globe className="h-4 w-4 text-indigo-600" />
            Language & locale
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <p className="text-xs text-slate-500 mb-3">
            Drives number formatting (1,234.56 vs 1.234,56), date order (May 22 vs 22/05), and currency symbol placement.
          </p>
          <select
            value={state.locale}
            onChange={(e) => setState((s) => ({ ...s, locale: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            {LOCALES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.flag}  {l.nativeName} — {l.englishName} ({l.code})
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {/* Timezone */}
      <Card className="border-slate-200/80 rounded-2xl">
        <CardHeader className="pb-2 px-5">
          <CardTitle className="text-sm text-slate-700 flex items-center gap-2">
            <Clock className="h-4 w-4 text-indigo-600" />
            Timezone
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <p className="text-xs text-slate-500 mb-3">
            All due dates, scheduled emails, daily reports, and timestamps render in this zone.
          </p>
          <select
            value={state.timezone}
            onChange={(e) => setState((s) => ({ ...s, timezone: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            {COMMON_TIMEZONES.map((tz) => (
              <option key={tz.id} value={tz.id}>{tz.label}</option>
            ))}
          </select>
          <p className="mt-2 text-xs text-slate-400">
            Stored as IANA timezone (e.g. <code className="font-mono">{state.timezone}</code>). Need a zone not in the list? You can edit it directly via the API.
          </p>
        </CardContent>
      </Card>

      {/* Fiscal year */}
      <Card className="border-slate-200/80 rounded-2xl">
        <CardHeader className="pb-2 px-5">
          <CardTitle className="text-sm text-slate-700 flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-indigo-600" />
            Fiscal year start
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <p className="text-xs text-slate-500 mb-3">
            Determines how P&amp;L, balance-sheet, and tax-period reports group your data.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {FISCAL_YEAR_PRESETS.map((p) => (
              <button
                key={p.value}
                onClick={() => setState((s) => ({ ...s, fiscal_year_start_month: p.value }))}
                className={`text-left p-3 rounded-xl border transition-all ${
                  state.fiscal_year_start_month === p.value
                    ? "border-indigo-400 bg-indigo-50 ring-2 ring-indigo-200"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <p className="text-sm font-medium text-slate-900">{p.label}</p>
                <p className="text-xs text-slate-500 mt-0.5">{p.countries}</p>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Tax-inclusive */}
      <Card className="border-slate-200/80 rounded-2xl">
        <CardHeader className="pb-2 px-5">
          <CardTitle className="text-sm text-slate-700 flex items-center gap-2">
            <Receipt className="h-4 w-4 text-indigo-600" />
            Pricing convention
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <p className="text-xs text-slate-500 mb-3">
            Do the prices on your quotes/invoices already include tax, or is tax added on top?
          </p>
          <div className="space-y-2">
            <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
              !state.tax_inclusive_pricing
                ? "border-indigo-400 bg-indigo-50 ring-2 ring-indigo-200"
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}>
              <input
                type="radio"
                checked={!state.tax_inclusive_pricing}
                onChange={() => setState((s) => ({ ...s, tax_inclusive_pricing: false }))}
                className="mt-1"
              />
              <div>
                <p className="text-sm font-medium text-slate-900">Tax exclusive (B2B convention)</p>
                <p className="text-xs text-slate-500">Common in the US, MY, SG. Tax is added at the bottom of the invoice.</p>
              </div>
            </label>
            <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
              state.tax_inclusive_pricing
                ? "border-indigo-400 bg-indigo-50 ring-2 ring-indigo-200"
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}>
              <input
                type="radio"
                checked={state.tax_inclusive_pricing}
                onChange={() => setState((s) => ({ ...s, tax_inclusive_pricing: true }))}
                className="mt-1"
              />
              <div>
                <p className="text-sm font-medium text-slate-900">Tax inclusive (B2C convention)</p>
                <p className="text-xs text-slate-500">Common in the EU, UK, AU, JP, NZ. Prices shown include VAT/GST.</p>
              </div>
            </label>
          </div>
        </CardContent>
      </Card>

      {/* Business profile */}
      <Card className="border-slate-200/80 rounded-2xl">
        <CardHeader className="pb-2 px-5">
          <CardTitle className="text-sm text-slate-700 flex items-center gap-2">
            <Building2 className="h-4 w-4 text-indigo-600" />
            Business profile
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5 space-y-4">
          <div>
            <p className="text-xs text-slate-500 mb-2">What kind of business is this?</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {BUSINESS_TYPES.map((b) => (
                <button
                  key={b.value}
                  onClick={() => setState((s) => ({ ...s, business_type: b.value }))}
                  className={`text-left p-3 rounded-xl border transition-all ${
                    state.business_type === b.value
                      ? "border-indigo-400 bg-indigo-50 ring-2 ring-indigo-200"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <p className="text-sm font-medium text-slate-900">{b.label}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{b.desc}</p>
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs text-slate-500 mb-2">How many people work in it?</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {EMPLOYEE_SIZES.map((b) => (
                <button
                  key={b.value}
                  onClick={() => setState((s) => ({ ...s, employee_size: b.value }))}
                  className={`text-left p-3 rounded-xl border transition-all ${
                    state.employee_size === b.value
                      ? "border-indigo-400 bg-indigo-50 ring-2 ring-indigo-200"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <p className="text-sm font-medium text-slate-900">{b.label}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{b.desc}</p>
                </button>
              ))}
            </div>
          </div>
          <p className="text-xs text-slate-400 pt-2 border-t border-slate-100">
            Tip: these answers help us pre-select the right modules for you. You can change which modules are enabled anytime from{" "}
            <Link href="/dashboard/settings/modules" className="text-indigo-600 hover:underline">Module Settings</Link>.
          </p>
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={save} disabled={saving} className="bg-indigo-600 hover:bg-indigo-700">
          {saving ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving…</> : "Save Region Settings"}
        </Button>
        <p className="text-xs text-slate-400">
          {formatDate(sampleDate, { locale: state.locale, timezone: state.timezone, dateStyle: "full" })}
        </p>
      </div>
    </div>
  );
}
