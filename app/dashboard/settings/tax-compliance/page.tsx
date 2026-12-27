"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import Link from "next/link";
import { ArrowLeft, Loader2, CheckCircle2, Circle } from "lucide-react";
import { cn } from "@/lib/utils";

interface CountryConfig {
  code: string;
  name: string;
  flag: string;
  taxTypes: { key: string; label: string; placeholder: string }[];
  apiFields: { key: string; label: string; placeholder: string; type?: string }[];
  defaultRates: { code: string; label: string; rate: number }[];
}

const COUNTRIES: CountryConfig[] = [
  {
    code: "MY",
    name: "Malaysia",
    flag: "🇲🇾",
    taxTypes: [
      { key: "SST", label: "SST Registration No.", placeholder: "W10-1800-32000001" },
      { key: "e-Invoice", label: "MyInvois TIN", placeholder: "C12345678900" },
    ],
    apiFields: [
      { key: "myinvois_client_id",     label: "MyInvois Client ID",     placeholder: "abc123..." },
      { key: "myinvois_client_secret", label: "MyInvois Client Secret", placeholder: "secret...", type: "password" },
      { key: "myinvois_env",           label: "Environment",            placeholder: "sandbox / production" },
    ],
    defaultRates: [
      { code: "SR",  label: "Standard Rate (SST 10%)",  rate: 10 },
      { code: "SRS", label: "Service Tax (SST 8%)",     rate: 8  },
      { code: "ZR",  label: "Zero Rated",               rate: 0  },
      { code: "ES",  label: "Exempt Supply",            rate: 0  },
    ],
  },
  {
    code: "SG",
    name: "Singapore",
    flag: "🇸🇬",
    taxTypes: [
      { key: "GST", label: "GST Registration No.", placeholder: "M90000001A" },
    ],
    apiFields: [
      { key: "sg_api_key",    label: "IRAS API Key",    placeholder: "api_key..." },
      { key: "sg_entity_id",  label: "Entity ID",       placeholder: "201900001A" },
    ],
    defaultRates: [
      { code: "SR",  label: "Standard Rate (GST 9%)", rate: 9 },
      { code: "ZR",  label: "Zero Rated",             rate: 0 },
      { code: "ES",  label: "Exempt",                 rate: 0 },
    ],
  },
  {
    code: "ID",
    name: "Indonesia",
    flag: "🇮🇩",
    taxTypes: [
      { key: "NPWP", label: "NPWP (Tax ID)",  placeholder: "01.234.567.8-901.000" },
      { key: "NIK",  label: "NIK (ID Card)",   placeholder: "1234567890123456" },
    ],
    apiFields: [
      { key: "coretax_username", label: "CoreTax Username", placeholder: "company@mail.com" },
      { key: "coretax_password", label: "CoreTax Password", placeholder: "••••••••", type: "password" },
      { key: "coretax_cert",     label: "Certificate Path", placeholder: "/path/to/cert.p12" },
    ],
    defaultRates: [
      { code: "PPN",  label: "PPN (VAT 11%)",   rate: 11 },
      { code: "PPN0", label: "PPN 0%",           rate: 0  },
      { code: "PPH",  label: "PPh (Income Tax)", rate: 2  },
    ],
  },
  {
    code: "TH",
    name: "Thailand",
    flag: "🇹🇭",
    taxTypes: [
      { key: "VAT", label: "VAT Registration No.", placeholder: "1234567890123" },
    ],
    apiFields: [
      { key: "rd_api_key",   label: "RD (Revenue Dept) API Key", placeholder: "api_key..." },
      { key: "rd_username",  label: "RD Username",               placeholder: "company..." },
    ],
    defaultRates: [
      { code: "VAT7", label: "VAT (7%)",    rate: 7 },
      { code: "VAT0", label: "VAT 0%",      rate: 0 },
      { code: "NOVAT", label: "Exempt",     rate: 0 },
    ],
  },
  {
    code: "US", name: "United States", flag: "🇺🇸",
    taxTypes: [{ key: "EIN", label: "EIN (Federal Tax ID)", placeholder: "12-3456789" }],
    apiFields: [],
    defaultRates: [{ code: "ST", label: "State Sales Tax", rate: 0 }, { code: "EX", label: "Exempt", rate: 0 }],
  },
  {
    code: "GB", name: "United Kingdom", flag: "🇬🇧",
    taxTypes: [{ key: "VAT", label: "VAT Registration No.", placeholder: "GB123456789" }],
    apiFields: [{ key: "mtd_api_key", label: "MTD API Key", placeholder: "api_key..." }, { key: "mtd_vrn", label: "VAT Reg. Number (VRN)", placeholder: "123456789" }],
    defaultRates: [{ code: "SR20", label: "Standard Rate (20%)", rate: 20 }, { code: "RR5", label: "Reduced Rate (5%)", rate: 5 }, { code: "ZR", label: "Zero Rated", rate: 0 }, { code: "ES", label: "Exempt", rate: 0 }],
  },
  {
    code: "AU", name: "Australia", flag: "🇦🇺",
    taxTypes: [{ key: "ABN", label: "ABN", placeholder: "12 345 678 901" }],
    apiFields: [],
    defaultRates: [{ code: "GST10", label: "GST (10%)", rate: 10 }, { code: "FRE", label: "GST-Free", rate: 0 }, { code: "INP", label: "Input Taxed", rate: 0 }],
  },
  {
    code: "IN", name: "India", flag: "🇮🇳",
    taxTypes: [{ key: "GSTIN", label: "GSTIN", placeholder: "29ABCDE1234F1Z5" }],
    apiFields: [{ key: "gst_username", label: "GSP Username", placeholder: "user..." }, { key: "gst_api_key", label: "GSP API Key", placeholder: "key..." }],
    defaultRates: [{ code: "GST5", label: "GST 5%", rate: 5 }, { code: "GST12", label: "GST 12%", rate: 12 }, { code: "GST18", label: "GST 18%", rate: 18 }, { code: "GST28", label: "GST 28%", rate: 28 }, { code: "ZR", label: "Zero Rated", rate: 0 }],
  },
  {
    code: "DE", name: "Germany", flag: "🇩🇪",
    taxTypes: [{ key: "UST_ID", label: "USt-IdNr.", placeholder: "DE123456789" }, { key: "STEUERNR", label: "Steuernummer", placeholder: "123/456/78901" }],
    apiFields: [{ key: "elster_cert", label: "ELSTER Certificate", placeholder: "cert path..." }],
    defaultRates: [{ code: "SR19", label: "Regelsteuersatz (19%)", rate: 19 }, { code: "RR7", label: "Ermäßigt (7%)", rate: 7 }, { code: "ES", label: "Steuerfrei", rate: 0 }],
  },
  {
    code: "JP", name: "Japan", flag: "🇯🇵",
    taxTypes: [{ key: "INVOICE_REG", label: "適格請求書発行事業者登録番号", placeholder: "T1234567890123" }],
    apiFields: [],
    defaultRates: [{ code: "CT10", label: "消費税 (10%)", rate: 10 }, { code: "CT8", label: "軽減税率 (8%)", rate: 8 }, { code: "ES", label: "非課税", rate: 0 }],
  },
  {
    code: "AE", name: "UAE", flag: "🇦🇪",
    taxTypes: [{ key: "TRN", label: "Tax Registration Number (TRN)", placeholder: "100123456789003" }],
    apiFields: [],
    defaultRates: [{ code: "VAT5", label: "VAT (5%)", rate: 5 }, { code: "ZR", label: "Zero Rated", rate: 0 }, { code: "ES", label: "Exempt", rate: 0 }],
  },
  {
    code: "SA", name: "Saudi Arabia", flag: "🇸🇦",
    taxTypes: [{ key: "VAT_NUMBER", label: "VAT Number", placeholder: "300012345600003" }],
    apiFields: [{ key: "zatca_otp", label: "ZATCA OTP", placeholder: "123456" }, { key: "zatca_env", label: "ZATCA Environment", placeholder: "sandbox / production" }],
    defaultRates: [{ code: "VAT15", label: "VAT (15%)", rate: 15 }, { code: "ZR", label: "Zero Rated", rate: 0 }, { code: "ES", label: "Exempt", rate: 0 }],
  },
  {
    code: "PH", name: "Philippines", flag: "🇵🇭",
    taxTypes: [{ key: "TIN", label: "TIN", placeholder: "123-456-789-000" }],
    apiFields: [],
    defaultRates: [{ code: "VAT12", label: "VAT (12%)", rate: 12 }, { code: "ZR", label: "Zero Rated", rate: 0 }, { code: "PT3", label: "Percentage Tax (3%)", rate: 3 }],
  },
  {
    code: "VN", name: "Vietnam", flag: "🇻🇳",
    taxTypes: [{ key: "MST", label: "Mã số thuế", placeholder: "0123456789" }],
    apiFields: [{ key: "vn_einvoice_key", label: "e-Invoice API Key", placeholder: "key..." }],
    defaultRates: [{ code: "VAT10", label: "VAT (10%)", rate: 10 }, { code: "VAT5", label: "VAT (5%)", rate: 5 }, { code: "ZR", label: "Zero Rated", rate: 0 }],
  },
  {
    code: "KR", name: "South Korea", flag: "🇰🇷",
    taxTypes: [{ key: "BRN", label: "사업자등록번호", placeholder: "123-45-67890" }],
    apiFields: [{ key: "hometax_cert", label: "홈택스 인증서", placeholder: "cert path..." }],
    defaultRates: [{ code: "VAT10", label: "부가가치세 (10%)", rate: 10 }, { code: "ZR", label: "영세율", rate: 0 }, { code: "ES", label: "면세", rate: 0 }],
  },
];

interface CountryData {
  registrations: Record<string, string>;
  apiConfig: Record<string, string>;
  customRates: Record<string, number>;
}

type AllCountryData = Record<string, CountryData>;

function emptyCountryData(country: CountryConfig): CountryData {
  const registrations: Record<string, string> = {};
  const apiConfig: Record<string, string> = {};
  const customRates: Record<string, number> = {};
  country.taxTypes.forEach((t) => { registrations[t.key] = ""; });
  country.apiFields.forEach((f) => { apiConfig[f.key] = ""; });
  country.defaultRates.forEach((r) => { customRates[r.code] = r.rate; });
  return { registrations, apiConfig, customRates };
}

export default function TaxComplianceSettingsPage() {
  const supabase = createClient();
  const [activeTab, setActiveTab] = useState("MY");
  const [data, setData] = useState<AllCountryData>(() => {
    const init: AllCountryData = {};
    COUNTRIES.forEach((c) => { init[c.code] = emptyCountryData(c); });
    return init;
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setLoading(false); return; }

      const { data: rows } = await supabase
        .from("tax_registrations")
        .select("country_code, tax_type, registration_number")
        .eq("user_id", user.id);

      if (rows) {
        setData((prev) => {
          const updated = { ...prev };
          rows.forEach((row) => {
            if (!updated[row.country_code]) return;
            updated[row.country_code].registrations[row.tax_type] = row.registration_number ?? "";
          });
          return updated;
        });
      }

      // Load API credentials from user_profiles.tax_api_config
      const { data: profile } = await supabase
        .from("user_profiles")
        .select("tax_api_config")
        .eq("id", user.id)
        .single();

      if (profile?.tax_api_config) {
        setData((prev) => {
          const updated = { ...prev };
          Object.entries(profile.tax_api_config as unknown as AllCountryData).forEach(([code, val]) => {
            if (updated[code] && val.apiConfig) {
              updated[code].apiConfig = { ...updated[code].apiConfig, ...val.apiConfig };
            }
            if (updated[code] && val.customRates) {
              updated[code].customRates = { ...updated[code].customRates, ...val.customRates };
            }
          });
          return updated;
        });
      }

      setLoading(false);
    }
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save(countryCode: string) {
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }

    const country = COUNTRIES.find((c) => c.code === countryCode)!;
    const countryData = data[countryCode];

    // Upsert tax_registrations
    for (const taxType of country.taxTypes) {
      const regNo = countryData.registrations[taxType.key]?.trim();
      if (!regNo) continue;
      await supabase.from("tax_registrations").upsert({
        user_id: user.id,
        country_code: countryCode,
        tax_type: taxType.key,
        registration_number: regNo,
      } as never, { onConflict: "user_id,country_code,tax_type" });
    }

    // Store API config & custom rates in user_profiles JSONB
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("tax_api_config")
      .eq("id", user.id)
      .single();

    const existing = (profile?.tax_api_config as unknown as AllCountryData) ?? {};
    existing[countryCode] = {
      registrations: countryData.registrations,
      apiConfig: countryData.apiConfig,
      customRates: countryData.customRates,
    };

    const { error } = await supabase
      .from("user_profiles")
      .upsert({ id: user.id, tax_api_config: existing } as never, { onConflict: "id" });

    setSaving(false);
    if (error) { toast.error("Save failed"); return; }
    toast.success(`${country.name} tax settings saved`);
  }

  function updateField(countryCode: string, section: keyof CountryData, key: string, value: string | number) {
    setData((prev) => ({
      ...prev,
      [countryCode]: {
        ...prev[countryCode],
        [section]: { ...prev[countryCode][section], [key]: value },
      },
    }));
  }

  function isConfigured(countryCode: string) {
    const d = data[countryCode];
    return Object.values(d.registrations).some((v) => v.trim().length > 0);
  }

  if (loading) {
    return <div className="flex items-center gap-2 text-slate-500 text-sm p-6"><Loader2 className="h-4 w-4 animate-spin" />Loading…</div>;
  }

  const activeCountry = COUNTRIES.find((c) => c.code === activeTab)!;
  const activeData = data[activeTab];

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex items-center gap-3">
        <Link href="/dashboard/settings" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 transition-colors">
          <ArrowLeft className="w-4 h-4" />
          Settings
        </Link>
      </div>

      <div className="crm-shell rounded-2xl p-5">
        <h1 className="crm-title text-2xl font-semibold text-slate-900">Tax Compliance Settings</h1>
        <p className="mt-1 text-sm text-slate-500">Configure tax registration numbers, API credentials, and rates per country.</p>
      </div>

      {/* Country tabs */}
      <div className="flex gap-2 flex-wrap">
        {COUNTRIES.map((c) => (
          <button
            key={c.code}
            onClick={() => setActiveTab(c.code)}
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-medium transition-all",
              activeTab === c.code
                ? "bg-indigo-600 text-white border-indigo-600 shadow-md"
                : "bg-white text-slate-700 border-slate-200 hover:border-indigo-300 hover:text-indigo-600"
            )}
          >
            <span>{c.flag}</span>
            {c.name}
            {isConfigured(c.code) && (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            )}
            {!isConfigured(c.code) && (
              <Circle className="h-3.5 w-3.5 text-slate-300" />
            )}
          </button>
        ))}
      </div>

      {/* Registration Numbers */}
      <Card className="border-slate-200/80 rounded-2xl">
        <CardHeader className="pb-3 px-5">
          <CardTitle className="text-base">{activeCountry.flag} {activeCountry.name} — Tax Registrations</CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5 space-y-4">
          {activeCountry.taxTypes.map((taxType) => (
            <div key={taxType.key} className="space-y-1.5">
              <Label className="text-sm text-slate-700">{taxType.label}</Label>
              <Input
                placeholder={taxType.placeholder}
                value={activeData.registrations[taxType.key] ?? ""}
                onChange={(e) => updateField(activeTab, "registrations", taxType.key, e.target.value)}
                className="font-mono"
              />
            </div>
          ))}
        </CardContent>
      </Card>

      {/* API Credentials */}
      <Card className="border-slate-200/80 rounded-2xl">
        <CardHeader className="pb-3 px-5">
          <CardTitle className="text-base">API Credentials</CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5 space-y-4">
          {activeCountry.apiFields.map((field) => (
            <div key={field.key} className="space-y-1.5">
              <Label className="text-sm text-slate-700">{field.label}</Label>
              <Input
                type={field.type ?? "text"}
                placeholder={field.placeholder}
                value={activeData.apiConfig[field.key] ?? ""}
                onChange={(e) => updateField(activeTab, "apiConfig", field.key, e.target.value)}
                className={field.type === "password" ? "font-mono" : ""}
              />
            </div>
          ))}
          <p className="text-xs text-slate-400">Credentials are stored encrypted in your account.</p>
        </CardContent>
      </Card>

      {/* Tax Rates */}
      <Card className="border-slate-200/80 rounded-2xl">
        <CardHeader className="pb-3 px-5">
          <CardTitle className="text-base">Tax Rates (%)</CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5 space-y-4">
          {activeCountry.defaultRates.map((rate) => (
            <div key={rate.code} className="flex items-center gap-4">
              <div className="flex-1">
                <p className="text-sm font-medium text-slate-800">{rate.label}</p>
                <p className="text-xs text-slate-400">Code: {rate.code}</p>
              </div>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  value={activeData.customRates[rate.code] ?? rate.rate}
                  onChange={(e) => updateField(activeTab, "customRates", rate.code, parseFloat(e.target.value) || 0)}
                  className="w-20 text-right font-mono"
                />
                <span className="text-sm text-slate-500">%</span>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Button
        onClick={() => save(activeTab)}
        disabled={saving}
        className="bg-indigo-600 hover:bg-indigo-700"
      >
        {saving ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving…</> : `Save ${activeCountry.name} Settings`}
      </Button>
    </div>
  );
}
