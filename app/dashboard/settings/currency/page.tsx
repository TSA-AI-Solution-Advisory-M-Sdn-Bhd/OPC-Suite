"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import Link from "next/link";
import { ArrowLeft, Loader2, Check, DollarSign } from "lucide-react";
import { ALL_CURRENCIES, getCurrencyForCountry } from "@/lib/constants/countries";

export default function CurrencySettingsPage() {
  const supabase = createClient();
  const [selected, setSelected] = useState("USD");
  const [countryCode, setCountryCode] = useState("US");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("user_profiles")
        .select("default_currency, country_code")
        .eq("id", user.id)
        .single();
      if (data?.default_currency) setSelected(data.default_currency);
      if (data?.country_code) setCountryCode(data.country_code);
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
      .upsert({ id: user.id, default_currency: selected }, { onConflict: "id" });
    setSaving(false);
    if (error) { toast.error(`Save failed: ${error.message}`); return; }
    try { localStorage.setItem("opc_default_currency", selected); } catch { /* ignore */ }
    toast.success("Default currency updated");
  }

  if (loading) {
    return <div className="flex items-center gap-2 text-slate-500 text-sm p-6"><Loader2 className="h-4 w-4 animate-spin" />Loading…</div>;
  }

  return (
    <div className="max-w-2xl space-y-5">
      <div className="flex items-center gap-3">
        <Link href="/dashboard/settings" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 transition-colors">
          <ArrowLeft className="w-4 h-4" />
          Settings
        </Link>
      </div>

      <div className="crm-shell rounded-2xl p-5">
        <h1 className="crm-title text-2xl font-semibold text-slate-900">Currency</h1>
        <p className="mt-1 text-sm text-slate-500">Choose the default currency used across all modules — Sales Orders, Purchases, Accounting, and more.</p>
      </div>

      <Card className="border-slate-200/80 rounded-2xl">
        <CardHeader className="pb-2 px-5">
          <CardTitle className="text-sm text-slate-700 flex items-center gap-2">
            <DollarSign className="h-4 w-4 text-indigo-600" />
            Select Default Currency
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <p className="text-xs text-slate-500 mb-3">
            Recommended for your country: <strong>{getCurrencyForCountry(countryCode)}</strong>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ALL_CURRENCIES.map((c) => (
              <button
                key={c.code}
                onClick={() => setSelected(c.code)}
                className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${
                  selected === c.code
                    ? "border-indigo-400 bg-indigo-50 ring-2 ring-indigo-200"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <span className="text-lg">{c.code.slice(0, 2).toUpperCase()}</span>
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-medium ${selected === c.code ? "text-indigo-700" : "text-slate-800"}`}>
                    {c.code} — {c.symbol}
                  </p>
                  <p className="text-xs text-slate-500 truncate">{c.name}</p>
                </div>
                {selected === c.code && <Check className="h-4 w-4 text-indigo-600 shrink-0" />}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Button onClick={save} disabled={saving} className="bg-indigo-600 hover:bg-indigo-700">
        {saving ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving…</> : "Save Currency"}
      </Button>
    </div>
  );
}
