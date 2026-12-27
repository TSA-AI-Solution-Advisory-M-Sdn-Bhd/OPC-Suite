"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { BrainCircuit, Check, ChevronRight, ChevronLeft, Building2, Globe, Search, Upload, ImageIcon, X, Phone, Mail, FileText } from "lucide-react";
import { getAllPayrollCapabilities, type PayrollCountryCapabilities } from "@/modules/payroll/adapters";
import { COUNTRY_MAP, getCurrencyForCountry, ALL_CURRENCIES } from "@/lib/constants/countries";
import type { ModuleKey } from "@/lib/constants/modules";

const PAYROLL_COUNTRIES = getAllPayrollCapabilities();

const ALL_COUNTRIES: { code: string; name: string; flag: string }[] = [
  ...PAYROLL_COUNTRIES.map((c) => ({ code: c.country_code, name: c.country_name, flag: c.flag })),
  { code: "PH", name: "Philippines", flag: "🇵🇭" },
  { code: "VN", name: "Vietnam", flag: "🇻🇳" },
  { code: "KR", name: "South Korea", flag: "🇰🇷" },
  { code: "TW", name: "Taiwan", flag: "🇹🇼" },
  { code: "HK", name: "Hong Kong", flag: "🇭🇰" },
  { code: "NZ", name: "New Zealand", flag: "🇳🇿" },
  { code: "CA", name: "Canada", flag: "🇨🇦" },
  { code: "FR", name: "France", flag: "🇫🇷" },
  { code: "IT", name: "Italy", flag: "🇮🇹" },
  { code: "ES", name: "Spain", flag: "🇪🇸" },
  { code: "NL", name: "Netherlands", flag: "🇳🇱" },
  { code: "BR", name: "Brazil", flag: "🇧🇷" },
  { code: "MX", name: "Mexico", flag: "🇲🇽" },
  { code: "AE", name: "UAE", flag: "🇦🇪" },
  { code: "SA", name: "Saudi Arabia", flag: "🇸🇦" },
  { code: "ZA", name: "South Africa", flag: "🇿🇦" },
  { code: "NG", name: "Nigeria", flag: "🇳🇬" },
  { code: "KE", name: "Kenya", flag: "🇰🇪" },
  { code: "EG", name: "Egypt", flag: "🇪🇬" },
  { code: "PK", name: "Pakistan", flag: "🇵🇰" },
  { code: "BD", name: "Bangladesh", flag: "🇧🇩" },
  { code: "LK", name: "Sri Lanka", flag: "🇱🇰" },
  { code: "MM", name: "Myanmar", flag: "🇲🇲" },
  { code: "KH", name: "Cambodia", flag: "🇰🇭" },
  { code: "LA", name: "Laos", flag: "🇱🇦" },
].filter((c, i, arr) => arr.findIndex((x) => x.code === c.code) === i)
  .sort((a, b) => a.name.localeCompare(b.name));

// Import the central ModuleKey type so every industry's module list is
// type-checked against the canonical module catalogue.

interface Industry {
  id: string;
  label: string;
  icon: string;
  description: string;
  modules: ModuleKey[];
  /** Maps to user_profiles.business_type so the rest of the system can
   *  recommend modules + adapt UX later. */
  businessType: "service" | "product" | "digital" | "retail" | "hybrid";
}

const ALL_MODULES: { key: ModuleKey; label: string; description: string }[] = [
  { key: "contacts",       label: "Contacts",       description: "CRM contacts & leads" },
  { key: "products",       label: "Products",        description: "Product catalog & SKUs" },
  { key: "inventory",      label: "Inventory",       description: "Stock management" },
  { key: "sales_orders",   label: "Sales Orders",    description: "Customer orders & invoicing" },
  { key: "sales_pipeline", label: "Sales Pipeline",  description: "Kanban deal pipeline" },
  { key: "purchases",      label: "Purchases",       description: "Purchase orders & procurement" },
  { key: "suppliers",      label: "Suppliers",       description: "Vendor management" },
  { key: "accounting",     label: "Accounting",      description: "P&L, AR/AP & journal entries" },
  { key: "tax_compliance", label: "Tax Compliance",  description: "e-Invoice, SST/GST/VAT" },

  { key: "hrm",            label: "HRM",             description: "Employee management" },
  { key: "payroll",        label: "Payroll",         description: "Salary & statutory deductions" },
  { key: "return_goods",   label: "Returns",          description: "Customer & supplier return goods" },
  { key: "expense_claims", label: "Expense Claims",   description: "Employee expense reimbursement with OCR" },
  { key: "documents",      label: "Documents",         description: "Centralized document management" },
];

const INDUSTRIES: Industry[] = [
  {
    id: "retail",
    label: "Retail / E-Commerce",
    icon: "🛍️",
    description: "Physical or online store selling products",
    modules: ["contacts","products","inventory","sales_orders","purchases","suppliers","accounting","tax_compliance","return_goods","quotations","calendar","documents"],
    businessType: "retail",
  },
  {
    id: "trading",
    label: "Trading / Distribution",
    icon: "📦",
    description: "Wholesale distribution and trading business",
    modules: ["contacts","products","inventory","sales_orders","sales_pipeline","quotations","purchases","suppliers","accounting","tax_compliance","return_goods","calendar","documents"],
    businessType: "product",
  },
  {
    id: "services",
    label: "Services / Consulting",
    icon: "💼",
    description: "Professional services and consulting firm",
    modules: ["contacts","quotations","sales_orders","sales_pipeline","projects","accounting","tax_compliance","calendar","activities","notes","documents"],
    businessType: "service",
  },
  {
    id: "manufacturing",
    label: "Manufacturing",
    icon: "🏭",
    description: "Factory or production-based business",
    modules: ["contacts","products","inventory","quotations","sales_orders","purchases","suppliers","accounting","tax_compliance","return_goods","calendar","documents"],
    businessType: "product",
  },
  {
    id: "tech",
    label: "Technology / SaaS",
    icon: "💻",
    description: "Software or technology company",
    modules: ["contacts","quotations","sales_orders","sales_pipeline","deals","accounting","tax_compliance","projects","calendar","activities","notes","documents"],
    businessType: "digital",
  },
  {
    id: "hr",
    label: "HR / Staffing Agency",
    icon: "👥",
    description: "Human resource or staffing firm",
    modules: ["contacts","hrm","payroll","accounting","tax_compliance","calendar","activities","notes","documents"],
    businessType: "service",
  },
  {
    id: "general",
    label: "General Business",
    icon: "🏢",
    description: "Not sure yet — enable a balanced set",
    modules: ["contacts","products","inventory","quotations","sales_orders","sales_pipeline","purchases","suppliers","accounting","tax_compliance","calendar","activities","notes","documents","return_goods"],
    businessType: "hybrid",
  },
];

export default function OnboardingPage() {
  const router = useRouter();
  const supabase = createClient();

  const [step, setStep] = useState(1);
  const [companyName, setCompanyName] = useState("");
  const [companyAddress, setCompanyAddress] = useState("");
  const [companyPhone, setCompanyPhone] = useState("");
  const [companyEmail, setCompanyEmail] = useState("");
  const [companyRegistration, setCompanyRegistration] = useState("");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [selectedCountry, setSelectedCountry] = useState("");
  const [selectedCurrency, setSelectedCurrency] = useState("");
  const [countrySearch, setCountrySearch] = useState("");
  const [selectedIndustry, setSelectedIndustry] = useState<Industry | null>(null);
  const [modules, setModules] = useState<Record<ModuleKey, boolean>>(() => {
    const m: Record<string, boolean> = {};
    ALL_MODULES.forEach((mod) => { m[mod.key] = false; });
    return m as Record<ModuleKey, boolean>;
  });
  const [saving, setSaving] = useState(false);

  function handleLogoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast.error("Logo must be under 2 MB"); return; }
    if (!file.type.startsWith("image/")) { toast.error("Please upload an image file"); return; }
    setLogoFile(file);
    const reader = new FileReader();
    reader.onload = () => setLogoPreview(reader.result as string);
    reader.readAsDataURL(file);
  }

  const filteredCountries = countrySearch
    ? ALL_COUNTRIES.filter((c) =>
        c.name.toLowerCase().includes(countrySearch.toLowerCase()) ||
        c.code.toLowerCase().includes(countrySearch.toLowerCase())
      )
    : ALL_COUNTRIES;

  const selectedCountryInfo = ALL_COUNTRIES.find((c) => c.code === selectedCountry);
  const hasPayrollAdapter = PAYROLL_COUNTRIES.some((c) => c.country_code === selectedCountry);

  function selectIndustry(industry: Industry) {
    setSelectedIndustry(industry);
    const m: Record<string, boolean> = {};
    ALL_MODULES.forEach((mod) => { m[mod.key] = industry.modules.includes(mod.key); });
    setModules(m as Record<ModuleKey, boolean>);
  }

  function toggleModule(key: ModuleKey) {
    setModules((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  async function finish() {
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      let company_logo_url: string | null = null;

      if (logoFile) {
        const ext = logoFile.name.split(".").pop() || "png";
        const storagePath = `${user.id}/logo_${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("company-assets")
          .upload(storagePath, logoFile, { upsert: true });
        if (!upErr) {
          const { data: signed } = await supabase.storage
            .from("company-assets")
            .createSignedUrl(storagePath, 60 * 60 * 24 * 365 * 10);
          company_logo_url = signed?.signedUrl ?? null;
        }
      }

      // Best-effort browser locale/timezone capture so every report renders
      // in the user's region from day one without them touching settings.
      let browserLocale = "en-US";
      let browserTz = "UTC";
      try {
        const opts = Intl.DateTimeFormat().resolvedOptions();
        browserLocale = opts.locale || browserLocale;
        browserTz = opts.timeZone || browserTz;
      } catch { /* ignore */ }

      const { error } = await supabase.from("user_profiles").upsert({
        id: user.id,
        company_name: companyName || undefined,
        company_logo_url,
        company_address: companyAddress || null,
        company_phone: companyPhone || null,
        company_email: companyEmail || null,
        company_registration: companyRegistration || null,
        industry: selectedIndustry?.id,
        business_type: selectedIndustry?.businessType ?? null,
        employee_size: "solo",
        module_settings: modules,
        country_code: selectedCountry || "MY",
        company_country_code: selectedCountry || "MY",
        default_currency: selectedCurrency || getCurrencyForCountry(selectedCountry) || "USD",
        locale: browserLocale,
        timezone: browserTz,
        onboarding_completed: true,
      }, { onConflict: "id" });

      if (error) throw error;

      try { localStorage.removeItem("opc_module_settings_cache"); } catch { /* ignore */ }
      try { localStorage.removeItem("opc_company_info_cache"); } catch { /* ignore */ }
      try { localStorage.setItem("opc_default_currency", selectedCurrency || getCurrencyForCountry(selectedCountry) || "USD"); } catch { /* ignore */ }

      toast.success("Setup complete!");
      router.push("/dashboard");
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
      setSaving(false);
    }
  }

  const enabledCount = Object.values(modules).filter(Boolean).length;

  return (
    <div className="w-full max-w-2xl">
      {/* Logo */}
      <div className="flex items-center justify-center gap-3 mb-8">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-400 shadow-lg shadow-indigo-500/30 flex items-center justify-center">
          <BrainCircuit className="h-7 w-7 text-white" />
        </div>
        <span className="text-2xl font-bold text-white">OPC Suite</span>
      </div>

      {/* Progress */}
      <div className="flex items-center gap-2 mb-8">
        {[1, 2, 3, 4].map((s) => (
          <div key={s} className={`flex-1 h-1.5 rounded-full transition-all ${s <= step ? "bg-indigo-500" : "bg-white/10"}`} />
        ))}
      </div>

      <div className="bg-white rounded-3xl shadow-2xl overflow-hidden">
        {/* Step 1: Welcome */}
        {step === 1 && (
          <div className="p-8">
            <div className="mb-6">
              <div className="text-xs font-semibold text-indigo-600 uppercase tracking-widest mb-2">Step 1 of 4</div>
              <h1 className="text-2xl font-bold text-slate-900">Welcome! Let&apos;s set up your workspace</h1>
              <p className="mt-2 text-slate-500">This takes just 2 minutes. Tell us about your business to personalise your experience.</p>
            </div>

            <div className="space-y-4">
              {/* Company Logo */}
              <div className="space-y-2">
                <Label className="text-slate-700 font-medium">Company Logo</Label>
                <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoSelect} />
                {logoPreview ? (
                  <div className="flex items-center gap-4">
                    <div className="w-20 h-20 rounded-xl border-2 border-slate-200 overflow-hidden bg-white flex items-center justify-center">
                      <img src={logoPreview} alt="Logo preview" className="max-h-full max-w-full object-contain" />
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => logoInputRef.current?.click()}>Change</Button>
                      <Button variant="ghost" size="sm" onClick={() => { setLogoFile(null); setLogoPreview(null); }}><X className="h-4 w-4" /></Button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="w-full flex items-center gap-3 p-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-indigo-400 hover:bg-indigo-50/50 transition-all text-left"
                  >
                    <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center">
                      <ImageIcon className="h-6 w-6 text-slate-400" />
                    </div>
                    <div>
                      <div className="text-sm font-medium text-slate-700">Upload company logo</div>
                      <div className="text-xs text-slate-400">PNG, JPG up to 2 MB. Appears on all documents.</div>
                    </div>
                    <Upload className="h-4 w-4 text-slate-400 ml-auto" />
                  </button>
                )}
              </div>

              {/* Company Name */}
              <div className="space-y-2">
                <Label className="text-slate-700 font-medium">Company Name *</Label>
                <div className="relative">
                  <Building2 className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    className="pl-10 py-6 text-base"
                    placeholder="e.g. Acme Sdn Bhd"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    autoFocus
                  />
                </div>
              </div>

              {/* Company Address */}
              <div className="space-y-2">
                <Label className="text-slate-700 font-medium">Company Address</Label>
                <textarea
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 min-h-[60px] resize-none"
                  placeholder="e.g. 123 Jalan Ampang, 50450 Kuala Lumpur"
                  value={companyAddress}
                  onChange={(e) => setCompanyAddress(e.target.value)}
                  rows={2}
                />
              </div>

              {/* Phone & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-slate-700 font-medium text-xs">Phone</Label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <Input className="pl-9 text-sm" placeholder="+60 12-345 6789" value={companyPhone} onChange={(e) => setCompanyPhone(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-slate-700 font-medium text-xs">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <Input className="pl-9 text-sm" placeholder="info@company.com" value={companyEmail} onChange={(e) => setCompanyEmail(e.target.value)} />
                  </div>
                </div>
              </div>

              {/* Registration No */}
              <div className="space-y-1">
                <Label className="text-slate-700 font-medium text-xs">Company Registration No.</Label>
                <div className="relative">
                  <FileText className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <Input className="pl-9 text-sm" placeholder="e.g. 202301012345 (SSM)" value={companyRegistration} onChange={(e) => setCompanyRegistration(e.target.value)} />
                </div>
              </div>

              <p className="text-xs text-slate-400">This information will appear on your letterhead for all documents. You can update it anytime in Settings.</p>
            </div>

            <div className="mt-8 flex justify-end">
              <Button size="lg" onClick={() => setStep(2)} disabled={!companyName.trim()} className="px-8">
                Continue <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </div>
        )}

        {/* Step 2: Country Selection */}
        {step === 2 && (
          <div className="p-8">
            <div className="mb-6">
              <div className="text-xs font-semibold text-indigo-600 uppercase tracking-widest mb-2">Step 2 of 4</div>
              <h1 className="text-2xl font-bold text-slate-900">Where is your business located?</h1>
              <p className="mt-2 text-slate-500">This determines your payroll rules, tax compliance, and default currency.</p>
            </div>

            <div className="relative mb-4">
              <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                className="pl-10 py-5"
                placeholder="Search country…"
                value={countrySearch}
                onChange={(e) => setCountrySearch(e.target.value)}
                autoFocus
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
              {filteredCountries.map((c) => (
                <button
                  key={c.code}
                  onClick={() => { setSelectedCountry(c.code); setSelectedCurrency(getCurrencyForCountry(c.code)); }}
                  className={`text-left flex items-center gap-3 px-3 py-2.5 rounded-xl border transition-all ${
                    selectedCountry === c.code
                      ? "border-indigo-500 bg-indigo-50"
                      : "border-slate-200 hover:border-indigo-300 hover:bg-slate-50"
                  }`}
                >
                  <span className="text-xl">{c.flag}</span>
                  <div>
                    <div className="font-medium text-sm text-slate-900">{c.name}</div>
                    <div className="text-xs text-slate-400">{c.code}</div>
                  </div>
                  {selectedCountry === c.code && <Check className="h-4 w-4 text-indigo-600 ml-auto" />}
                </button>
              ))}
            </div>

            {selectedCountryInfo && (
              <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-500 flex items-center gap-2">
                <Globe className="h-4 w-4 text-indigo-500 flex-shrink-0" />
                <span>
                  {selectedCountryInfo.flag} <strong>{selectedCountryInfo.name}</strong>
                  {hasPayrollAdapter
                    ? " — Full payroll & tax compliance support"
                    : " — Generic payroll (custom deductions). Tax compliance in draft mode."}
                </span>
              </div>
            )}

            {selectedCountry && (
              <div className="mt-3">
                <label className="text-xs font-medium text-slate-600 mb-1.5 block">Default Currency</label>
                <select
                  value={selectedCurrency}
                  onChange={(e) => setSelectedCurrency(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {ALL_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>{c.code} — {c.name} ({c.symbol})</option>
                  ))}
                </select>
                <p className="text-xs text-slate-400 mt-1">Auto-selected based on your country. You can change it anytime.</p>
              </div>
            )}

            <div className="mt-6 flex justify-between">
              <Button variant="ghost" onClick={() => setStep(1)}>
                <ChevronLeft className="h-4 w-4 mr-1" /> Back
              </Button>
              <Button size="lg" onClick={() => setStep(3)} disabled={!selectedCountry} className="px-8">
                Continue <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </div>
        )}

        {/* Step 3: Industry */}
        {step === 3 && (
          <div className="p-8">
            <div className="mb-6">
              <div className="text-xs font-semibold text-indigo-600 uppercase tracking-widest mb-2">Step 3 of 4</div>
              <h1 className="text-2xl font-bold text-slate-900">What type of business are you running?</h1>
              <p className="mt-2 text-slate-500">We&apos;ll pre-select the most relevant modules. You can customise in the next step.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {INDUSTRIES.map((industry) => (
                <button
                  key={industry.id}
                  onClick={() => selectIndustry(industry)}
                  className={`text-left p-4 rounded-2xl border-2 transition-all ${
                    selectedIndustry?.id === industry.id
                      ? "border-indigo-500 bg-indigo-50"
                      : "border-slate-200 hover:border-indigo-300 hover:bg-slate-50"
                  }`}
                >
                  <div className="text-2xl mb-2">{industry.icon}</div>
                  <div className="font-semibold text-sm text-slate-900">{industry.label}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{industry.description}</div>
                  {selectedIndustry?.id === industry.id && (
                    <div className="mt-2 flex items-center gap-1 text-xs text-indigo-600 font-medium">
                      <Check className="h-3 w-3" /> {industry.modules.length} modules selected
                    </div>
                  )}
                </button>
              ))}
            </div>

            <div className="mt-8 flex justify-between">
              <Button variant="ghost" onClick={() => setStep(2)}>
                <ChevronLeft className="h-4 w-4 mr-1" /> Back
              </Button>
              <Button size="lg" onClick={() => setStep(4)} disabled={!selectedIndustry} className="px-8">
                Continue <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </div>
        )}

        {/* Step 4: Confirm Modules */}
        {step === 4 && (
          <div className="p-8">
            <div className="mb-6">
              <div className="text-xs font-semibold text-indigo-600 uppercase tracking-widest mb-2">Step 4 of 4</div>
              <h1 className="text-2xl font-bold text-slate-900">Confirm your modules</h1>
              <p className="mt-2 text-slate-500">
                We&apos;ve pre-selected modules for <strong>{selectedIndustry?.label}</strong>. Toggle any on or off.
                <span className="text-indigo-600 font-medium"> {enabledCount} enabled</span>
              </p>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {ALL_MODULES.map(({ key, label, description }) => {
                const enabled = modules[key];
                return (
                  <button
                    key={key}
                    onClick={() => toggleModule(key)}
                    className={`w-full text-left flex items-center gap-4 px-4 py-3 rounded-xl border transition-all ${
                      enabled
                        ? "border-indigo-200 bg-indigo-50"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-all ${
                      enabled ? "border-indigo-500 bg-indigo-500" : "border-slate-300"
                    }`}>
                      {enabled && <Check className="h-3 w-3 text-white" />}
                    </div>
                    <div>
                      <div className="font-medium text-sm text-slate-900">{label}</div>
                      <div className="text-xs text-slate-400">{description}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-6 rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
              You can always change enabled modules later in <strong>Settings → Modules</strong>.
            </div>

            <div className="mt-6 flex justify-between">
              <Button variant="ghost" onClick={() => setStep(3)}>
                <ChevronLeft className="h-4 w-4 mr-1" /> Back
              </Button>
              <Button size="lg" onClick={finish} disabled={saving || enabledCount === 0} className="px-8">
                {saving ? "Setting up…" : (
                  <><Check className="h-4 w-4 mr-1.5" /> Finish Setup</>
                )}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
