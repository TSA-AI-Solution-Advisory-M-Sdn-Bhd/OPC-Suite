"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  ArrowLeft, Save, Loader2, Check, CreditCard, Globe, Search,
  ChevronRight, ExternalLink, Shield, Star,
} from "lucide-react";

interface CredentialField {
  key: string;
  label: string;
  type: "text" | "password" | "select";
  placeholder?: string;
  required: boolean;
  options?: { value: string; label: string }[];
}

interface GatewayInfo {
  id: string;
  name: string;
  countries: string[];
  supported_currencies: string[];
  supported_methods: string[];
  credential_fields: CredentialField[];
  website: string;
  description: string;
}

const METHOD_LABELS: Record<string, { label: string; color: string }> = {
  card: { label: "Cards", color: "bg-blue-100 text-blue-700" },
  ewallet: { label: "E-Wallet", color: "bg-green-100 text-green-700" },
  bank_transfer: { label: "Bank Transfer", color: "bg-purple-100 text-purple-700" },
  qr: { label: "QR Pay", color: "bg-orange-100 text-orange-700" },
  bnpl: { label: "Buy Now Pay Later", color: "bg-pink-100 text-pink-700" },
};

export default function PaymentGatewaySettingsPage() {
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [search, setSearch] = useState("");

  const [currentGateway, setCurrentGateway] = useState<string | null>(null);
  const [selectedGateway, setSelectedGateway] = useState<GatewayInfo | null>(null);
  const [credentials, setCredentials] = useState<Record<string, string>>({});
  const [recommendedGateways, setRecommendedGateways] = useState<GatewayInfo[]>([]);
  const [allGateways, setAllGateways] = useState<GatewayInfo[]>([]);
  const [countryCode, setCountryCode] = useState("MY");

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/payment-gateway");
        const data = await res.json();
        setCurrentGateway(data.current_gateway);
        setRecommendedGateways(data.recommended_gateways || []);
        setAllGateways(data.all_gateways || []);
        setCountryCode(data.country_code || "MY");

        if (data.current_gateway) {
          const gw = (data.all_gateways || []).find((g: GatewayInfo) => g.id === data.current_gateway);
          if (gw) setSelectedGateway(gw);
        }

        if (data.has_credentials) {
          const { data: profile } = await supabase
            .from("user_profiles")
            .select("payment_gateway_credentials")
            .eq("id", (await supabase.auth.getUser()).data.user?.id ?? "")
            .single();
          if (profile?.payment_gateway_credentials) {
            // payment_gateway_credentials is stored as JSONB; cast through
            // unknown so the strongly-typed Json union doesn't bleed into our
            // Record<string,string> shape (callers stringify any values).
            setCredentials(
              profile.payment_gateway_credentials as unknown as Record<string, string>
            );
          }
        }
      } catch (e) {
        toast.error("Failed to load gateways");
      }
      setLoading(false);
    }
    load();
  }, []);

  function selectGateway(gw: GatewayInfo) {
    setSelectedGateway(gw);
    if (gw.id !== currentGateway) {
      setCredentials({});
    }
  }

  function updateCredential(key: string, value: string) {
    setCredentials((p) => ({ ...p, [key]: value }));
  }

  async function handleSave() {
    if (!selectedGateway) return;
    const missing = selectedGateway.credential_fields
      .filter((f) => f.required && !credentials[f.key]?.trim())
      .map((f) => f.label);
    if (missing.length) {
      toast.error(`Missing required fields: ${missing.join(", ")}`);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/payment-gateway", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gateway_id: selectedGateway.id,
          credentials,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setCurrentGateway(selectedGateway.id);
      setSaved(true);
      toast.success(`${selectedGateway.name} configured successfully`);
      setTimeout(() => setSaved(false), 3000);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function disconnectGateway() {
    setSaving(true);
    try {
      const res = await fetch("/api/payment-gateway", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gateway_id: null, credentials: {} }),
      });
      if (!res.ok) throw new Error("Failed to disconnect");
      setCurrentGateway(null);
      setSelectedGateway(null);
      setCredentials({});
      toast.success("Payment gateway disconnected");
    } catch {
      toast.error("Failed to disconnect");
    } finally {
      setSaving(false);
    }
  }

  const otherGateways = allGateways.filter(
    (g) => !recommendedGateways.some((r) => r.id === g.id)
  );

  const filteredRecommended = search
    ? recommendedGateways.filter((g) =>
        g.name.toLowerCase().includes(search.toLowerCase()) ||
        g.description.toLowerCase().includes(search.toLowerCase())
      )
    : recommendedGateways;

  const filteredOther = search
    ? otherGateways.filter((g) =>
        g.name.toLowerCase().includes(search.toLowerCase()) ||
        g.description.toLowerCase().includes(search.toLowerCase())
      )
    : otherGateways;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-5">
      <Link href="/dashboard/settings" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="w-4 h-4" /> Settings
      </Link>

      <div className="crm-shell rounded-2xl p-5">
        <h1 className="crm-title text-2xl font-semibold text-slate-900 flex items-center gap-2">
          <CreditCard className="h-6 w-6 text-indigo-600" /> Payment Gateway
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Connect a payment gateway to accept online payments through Sales Orders
        </p>
      </div>

      {/* Current status */}
      {currentGateway && selectedGateway && (
        <Card className="border-green-200 bg-green-50">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-green-100 flex items-center justify-center">
                <Shield className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <div className="font-semibold text-green-900">{selectedGateway.name}</div>
                <div className="text-xs text-green-700">Active payment gateway</div>
              </div>
            </div>
            <Button variant="outline" size="sm" className="text-red-500 border-red-200 hover:bg-red-50" onClick={disconnectGateway} disabled={saving}>
              Disconnect
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Gateway configuration panel */}
      {selectedGateway && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-indigo-100 flex items-center justify-center">
                  <CreditCard className="w-4 h-4 text-indigo-600" />
                </div>
                <div>
                  <div>{selectedGateway.name}</div>
                  <div className="text-xs font-normal text-slate-400">{selectedGateway.description}</div>
                </div>
              </div>
              <a href={selectedGateway.website} target="_blank" rel="noopener noreferrer" className="text-xs text-indigo-500 flex items-center gap-1 hover:underline">
                Visit site <ExternalLink className="w-3 h-3" />
              </a>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {selectedGateway.supported_methods.map((m) => {
                const info = METHOD_LABELS[m];
                return (
                  <span key={m} className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${info?.color ?? "bg-slate-100 text-slate-600"}`}>
                    {info?.label ?? m}
                  </span>
                );
              })}
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                {selectedGateway.supported_currencies.slice(0, 5).join(", ")}
                {selectedGateway.supported_currencies.length > 5 ? ` +${selectedGateway.supported_currencies.length - 5}` : ""}
              </span>
            </div>

            {selectedGateway.credential_fields.map((field) => (
              <div key={field.key} className="space-y-1.5">
                <Label className="flex items-center gap-1">
                  {field.label} {field.required && <span className="text-red-400">*</span>}
                </Label>
                {field.type === "select" ? (
                  <select
                    className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2"
                    value={credentials[field.key] || ""}
                    onChange={(e) => updateCredential(field.key, e.target.value)}
                  >
                    <option value="">Select…</option>
                    {field.options?.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                ) : (
                  <Input
                    type={field.type === "password" ? "password" : "text"}
                    value={credentials[field.key] || ""}
                    onChange={(e) => updateCredential(field.key, e.target.value)}
                    placeholder={field.placeholder}
                  />
                )}
              </div>
            ))}

            <div className="flex gap-3 pt-2">
              <Button onClick={handleSave} disabled={saving}>
                {saving ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving…</>
                ) : saved ? (
                  <><Check className="w-4 h-4 mr-2" /> Saved!</>
                ) : (
                  <><Save className="w-4 h-4 mr-2" /> Save & Activate</>
                )}
              </Button>
              {selectedGateway.id !== currentGateway && (
                <Button variant="ghost" onClick={() => setSelectedGateway(null)}>Cancel</Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Gateway selection */}
      {!selectedGateway && (
        <>
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              className="pl-10"
              placeholder="Search gateways…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {/* Recommended for your country */}
          {filteredRecommended.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Star className="w-4 h-4 text-amber-500" />
                <span className="text-sm font-semibold text-slate-700">Recommended for your country ({countryCode})</span>
              </div>
              <div className="grid gap-2">
                {filteredRecommended.map((gw) => (
                  <GatewayCard
                    key={gw.id}
                    gateway={gw}
                    isActive={gw.id === currentGateway}
                    onSelect={() => selectGateway(gw)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* All other gateways */}
          {filteredOther.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Globe className="w-4 h-4 text-slate-400" />
                <span className="text-sm font-semibold text-slate-700">All payment gateways</span>
              </div>
              <div className="grid gap-2">
                {filteredOther.map((gw) => (
                  <GatewayCard
                    key={gw.id}
                    gateway={gw}
                    isActive={gw.id === currentGateway}
                    onSelect={() => selectGateway(gw)}
                  />
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function GatewayCard({ gateway, isActive, onSelect }: { gateway: GatewayInfo; isActive: boolean; onSelect: () => void }) {
  return (
    <button
      onClick={onSelect}
      className={`w-full flex items-center gap-4 p-4 rounded-xl border text-left transition-all hover:shadow-md ${
        isActive
          ? "border-green-300 bg-green-50"
          : "border-slate-100 bg-white hover:border-slate-200"
      }`}
    >
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isActive ? "bg-green-100" : "bg-slate-100"}`}>
        <CreditCard className={`w-5 h-5 ${isActive ? "text-green-600" : "text-slate-500"}`} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-900 text-sm">{gateway.name}</span>
          {isActive && (
            <Badge className="text-[10px] bg-green-100 text-green-700 hover:bg-green-100">
              Active
            </Badge>
          )}
        </div>
        <div className="text-xs text-slate-500 mt-0.5 truncate">{gateway.description}</div>
        <div className="flex flex-wrap gap-1 mt-1.5">
          {gateway.supported_methods.slice(0, 3).map((m) => {
            const info = METHOD_LABELS[m];
            return (
              <span key={m} className={`text-[9px] font-medium px-1.5 py-0.5 rounded-full ${info?.color ?? "bg-slate-100 text-slate-500"}`}>
                {info?.label ?? m}
              </span>
            );
          })}
          {gateway.supported_methods.length > 3 && (
            <span className="text-[9px] text-slate-400">+{gateway.supported_methods.length - 3}</span>
          )}
        </div>
      </div>
      <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
    </button>
  );
}
