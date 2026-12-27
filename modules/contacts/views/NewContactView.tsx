"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Camera, Loader2, Plus, X, ScanLine, ShieldCheck, ShieldAlert, ShieldQuestion } from "lucide-react";
import { toast } from "sonner";
import { COUNTRIES } from "@/lib/constants/countries";

const PLATFORMS = ["whatsapp", "wechat", "facebook", "messenger"];

interface SocialHandle {
  platform: string;
  handle: string;
}

const defaultForm = {
  name: "",
  email: "",
  phone: "",
  office_phone: "",
  company: "",
  title: "",
  website: "",
  notes: "",
  // Structured address fields (migration 053)
  address_line_1: "",
  address_line_2: "",
  city: "",
  state_region: "",
  postal_code: "",
  country_code: "",
  // Tax compliance
  tax_id: "",
  tax_id_country: "",
  is_business: false,
};

export function NewContactForm() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState(defaultForm);
  const [socialHandles, setSocialHandles] = useState<SocialHandle[]>([]);
  const [loading, setLoading] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrPreview, setOcrPreview] = useState<string | null>(null);
  // Hold the scanned image bytes so we can attach them to the contact's
  // "Name Card" folder after the contact row is created.
  const [scannedCard, setScannedCard] = useState<{ base64: string; mimeType: string } | null>(null);

  // `is_business` is the only non-string field; rest are strings. We keep
  // a single setter to avoid a forest of useState calls.
  function updateForm<K extends keyof typeof form>(field: K, value: (typeof form)[K]) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  const [taxIdState, setTaxIdState] = useState<"idle" | "checking" | "valid" | "invalid">("idle");
  const [taxIdMessage, setTaxIdMessage] = useState<string | null>(null);

  /**
   * Verifies the tax_id against the live authority (VIES for EU). Runs
   * client-side via /api/tax-id/verify which does the syntax + remote check
   * and writes to the audit log. Updates UI state only — does NOT save the
   * contact; that happens on form submit.
   */
  async function verifyTaxId() {
    const country = form.tax_id_country || form.country_code;
    if (!country || !form.tax_id) {
      toast.error("Enter both country and tax ID first");
      return;
    }
    setTaxIdState("checking");
    setTaxIdMessage(null);
    try {
      const res = await fetch("/api/tax-id/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ country, tax_id: form.tax_id }),
      });
      const json = (await res.json()) as { is_valid?: boolean; name?: string; error?: string };
      if (!res.ok) {
        setTaxIdState("invalid");
        setTaxIdMessage(json.error || "Verification failed");
        toast.error(json.error || "Verification failed");
        return;
      }
      if (json.is_valid) {
        setTaxIdState("valid");
        setTaxIdMessage(json.name ? `Registered to: ${json.name}` : "Valid tax ID");
        toast.success("Tax ID verified");
        // Auto-fill company name if VIES returned one and we don't have it yet
        if (json.name && !form.company) updateForm("company", json.name);
      } else {
        setTaxIdState("invalid");
        setTaxIdMessage(json.error || "Tax ID is not currently valid in the official register");
      }
    } catch (e) {
      setTaxIdState("invalid");
      setTaxIdMessage(e instanceof Error ? e.message : "Network error");
    }
  }

  function addSocialHandle() {
    setSocialHandles((prev) => [...prev, { platform: "whatsapp", handle: "" }]);
  }

  function updateHandle(idx: number, field: "platform" | "handle", val: string) {
    setSocialHandles((prev) => prev.map((h, i) => i === idx ? { ...h, [field]: val } : h));
  }

  function removeHandle(idx: number) {
    setSocialHandles((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleOCR(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setOcrLoading(true);
    setOcrPreview(URL.createObjectURL(file));

    // Send the image inline as base64 — avoids a Storage bucket round-trip
    // (the `contacts` bucket isn't provisioned) and matches the flow in
    // components/crm/business-card-scanner.tsx.
    let base64: string;
    try {
      base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = reader.result as string;
          resolve(dataUrl.split(",")[1] ?? "");
        };
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
    } catch {
      setOcrLoading(false);
      toast.error("Could not read the image file");
      return;
    }

    const mimeType = file.type || "image/jpeg";
    // Stash the bytes — we'll upload them into the Documents → "Name Card"
    // folder after the contact is saved (handleSubmit).
    setScannedCard({ base64, mimeType });

    const res = await fetch("/api/contacts/scan-card", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageBase64: base64, mimeType }),
    });

    setOcrLoading(false);

    if (res.status === 402) {
      toast.error("Please set your AI API Key in Settings → AI.");
      return;
    }
    if (!res.ok) { toast.error("OCR extraction failed"); return; }

    const { contact: extracted, error: apiError } = (await res.json()) as {
      contact?: Record<string, string | null>;
      error?: string;
    };
    if (apiError || !extracted) { toast.error("OCR extraction failed"); return; }

    setForm((prev) => ({
      ...prev,
      name: extracted.name ?? "",
      email: extracted.email ?? "",
      phone: extracted.phone ?? "",
      company: extracted.company ?? "",
      title: extracted.title ?? "",
      // OCR text address goes into address_line_1 — the user can re-format
      // into structured fields afterwards.
      address_line_1: extracted.address ?? "",
      website: extracted.website ?? "",
      notes: "",
    }));

    const handles: SocialHandle[] = [];
    if (extracted.whatsapp) handles.push({ platform: "whatsapp", handle: extracted.whatsapp });
    if (extracted.wechat) handles.push({ platform: "wechat", handle: extracted.wechat });
    if (extracted.linkedin) handles.push({ platform: "linkedin", handle: extracted.linkedin });
    setSocialHandles(handles);

    toast.success("Business card extracted — review and save");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) { toast.error("Name is required"); return; }
    setLoading(true);

    const res = await fetch("/api/contacts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        social_handles: socialHandles.filter((h) => h.handle.trim()),
      }),
    });

    setLoading(false);
    if (!res.ok) { toast.error("Failed to create contact"); return; }
    const contact = await res.json();

    // Persist the scanned business-card image alongside the contact:
    // uploaded to the "Name Card" Documents folder, named after the
    // contact. Best-effort: a failure here doesn't block the redirect
    // (the contact row is already saved).
    if (scannedCard) {
      try {
        const cardRes = await fetch(`/api/contacts/${contact.id}/business-card`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(scannedCard),
        });
        if (!cardRes.ok) {
          const { error: cardErr } = (await cardRes.json().catch(() => ({}))) as { error?: string };
          toast.warning(`Contact saved, but the business card image was not stored: ${cardErr ?? cardRes.statusText}`);
        }
      } catch {
        toast.warning("Contact saved, but the business card image upload failed");
      }
    }

    toast.success("Contact created!");
    router.push(`/dashboard/contacts/${contact.id}`);
  }

  return (
    <div className="space-y-6">
      {/* OCR Business Card Scanner */}
      <Card className="border-indigo-200 bg-indigo-50/50">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-indigo-700 flex items-center gap-2">
            <ScanLine className="h-4 w-4" />
            Scan Business Card (OCR)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4">
            {ocrPreview && (
              <img src={ocrPreview} alt="Business card" className="h-24 w-auto rounded-lg border border-indigo-200 object-contain" />
            )}
            <div>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleOCR} />
              <Button
                type="button"
                variant="outline"
                className="border-indigo-300 text-indigo-700 hover:bg-indigo-100"
                onClick={() => fileRef.current?.click()}
                disabled={ocrLoading}
              >
                {ocrLoading ? (
                  <><Loader2 className="h-4 w-4 animate-spin mr-2" />Extracting...</>
                ) : (
                  <><Camera className="h-4 w-4 mr-2" />Upload Business Card</>
                )}
              </Button>
              <p className="text-xs text-indigo-500 mt-1">AI will auto-fill the form below</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Contact Form */}
      <form onSubmit={handleSubmit}>
        <Card className="border-slate-200">
          <CardHeader>
            <CardTitle className="text-base">Contact Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Full Name *</Label>
                <Input id="name" value={form.name} onChange={(e) => updateForm("name", e.target.value)} placeholder="Jane Smith" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="company">Company</Label>
                <Input id="company" value={form.company} onChange={(e) => updateForm("company", e.target.value)} placeholder="Acme Corp" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="title">Job Title</Label>
                <Input id="title" value={form.title} onChange={(e) => updateForm("title", e.target.value)} placeholder="Sales Manager" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" value={form.email} onChange={(e) => updateForm("email", e.target.value)} placeholder="jane@acme.com" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Mobile Phone</Label>
                <Input id="phone" value={form.phone} onChange={(e) => updateForm("phone", e.target.value)} placeholder="+1 555 000 0000" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="office_phone">Office Phone</Label>
                <Input id="office_phone" value={form.office_phone} onChange={(e) => updateForm("office_phone", e.target.value)} placeholder="+60 3-1234 5678" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="website">Website</Label>
                <Input id="website" value={form.website} onChange={(e) => updateForm("website", e.target.value)} placeholder="https://acme.com" />
              </div>
            </div>
            <Separator />

            {/* Structured address — works across countries (UK vs JP vs US ordering) */}
            <div>
              <Label className="text-sm font-semibold">Address</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
                <div className="sm:col-span-2 space-y-1.5">
                  <Label htmlFor="address_line_1" className="text-xs text-slate-500">Address line 1</Label>
                  <Input id="address_line_1" value={form.address_line_1} onChange={(e) => updateForm("address_line_1", e.target.value)} placeholder="Street + building" />
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <Label htmlFor="address_line_2" className="text-xs text-slate-500">Address line 2 <span className="text-slate-400">(optional)</span></Label>
                  <Input id="address_line_2" value={form.address_line_2} onChange={(e) => updateForm("address_line_2", e.target.value)} placeholder="Apartment, suite, unit" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="city" className="text-xs text-slate-500">City</Label>
                  <Input id="city" value={form.city} onChange={(e) => updateForm("city", e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="state_region" className="text-xs text-slate-500">State / Province</Label>
                  <Input id="state_region" value={form.state_region} onChange={(e) => updateForm("state_region", e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="postal_code" className="text-xs text-slate-500">Postal code</Label>
                  <Input id="postal_code" value={form.postal_code} onChange={(e) => updateForm("postal_code", e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="country_code" className="text-xs text-slate-500">Country</Label>
                  <select
                    id="country_code"
                    value={form.country_code}
                    onChange={(e) => updateForm("country_code", e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="">— Select —</option>
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <Separator />

            {/* Tax ID — used for invoicing, e-invoice compliance, EU reverse charge */}
            <div>
              <div className="flex items-center gap-3">
                <Label className="text-sm font-semibold">Tax ID</Label>
                <label className="flex items-center gap-1.5 text-xs text-slate-500 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_business}
                    onChange={(e) => updateForm("is_business", e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300"
                  />
                  Business contact (B2B)
                </label>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Required to issue tax-compliant invoices. For EU customers we can verify the VAT ID with VIES.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-[1fr,2fr,auto] gap-2 mt-2">
                <select
                  value={form.tax_id_country}
                  onChange={(e) => updateForm("tax_id_country", e.target.value)}
                  className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">Country code</option>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
                  ))}
                </select>
                <Input
                  value={form.tax_id}
                  onChange={(e) => updateForm("tax_id", e.target.value)}
                  placeholder="e.g. DE123456789, GB987654321, MY1234567890"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={verifyTaxId}
                  disabled={taxIdState === "checking" || !form.tax_id || !(form.tax_id_country || form.country_code)}
                >
                  {taxIdState === "checking" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Verify"}
                </Button>
              </div>
              {taxIdState !== "idle" && (
                <div className={`mt-2 flex items-start gap-1.5 text-xs ${
                  taxIdState === "valid" ? "text-emerald-700" :
                  taxIdState === "invalid" ? "text-rose-700" :
                  "text-slate-500"
                }`}>
                  {taxIdState === "valid"   && <ShieldCheck className="h-3.5 w-3.5 mt-0.5" />}
                  {taxIdState === "invalid" && <ShieldAlert className="h-3.5 w-3.5 mt-0.5" />}
                  {taxIdState === "checking" && <ShieldQuestion className="h-3.5 w-3.5 mt-0.5" />}
                  <span>{taxIdMessage}</span>
                </div>
              )}
            </div>

            <Separator />

            <div className="space-y-2">
              <Label htmlFor="notes">Notes</Label>
              <Textarea id="notes" rows={3} value={form.notes} onChange={(e) => updateForm("notes", e.target.value)} placeholder="Any additional notes..." />
            </div>

            <Separator />

            {/* Social Handles */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>Messaging Handles</Label>
                <Button type="button" variant="outline" size="sm" onClick={addSocialHandle}>
                  <Plus className="h-3 w-3 mr-1" />
                  Add
                </Button>
              </div>
              {socialHandles.map((handle, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    value={handle.platform}
                    onChange={(e) => updateHandle(idx, "platform", e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {PLATFORMS.map((p) => (
                      <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>
                    ))}
                  </select>
                  <Input
                    className="flex-1"
                    placeholder="Username or phone number"
                    value={handle.handle}
                    onChange={(e) => updateHandle(idx, "handle", e.target.value)}
                  />
                  <Button type="button" variant="ghost" size="icon" onClick={() => removeHandle(idx)}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>

            <div className="flex gap-3 pt-2">
              <Button type="submit" className="bg-indigo-600 hover:bg-indigo-700" disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Save Contact
              </Button>
              <Button type="button" variant="outline" onClick={() => router.back()}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
