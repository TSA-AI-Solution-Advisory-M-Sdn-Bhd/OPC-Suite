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
  ArrowLeft, Truck, Save, Loader2, Check, FlaskConical,
  ChevronDown, ChevronUp, ExternalLink,
} from "lucide-react";
import { COMMON_CARRIERS } from "@/lib/tracking/providers";

const PROVIDERS = [
  {
    id: "aftership",
    name: "AfterShip",
    description: "Most popular multi-carrier tracking API. Supports 1,100+ carriers globally.",
    docsUrl: "https://developers.aftership.com/",
    signupUrl: "https://accounts.aftership.com/register",
  },
  {
    id: "trackingmore",
    name: "TrackingMore",
    description: "Real-time tracking for 1,200+ carriers. Competitive pricing.",
    docsUrl: "https://www.trackingmore.com/docs/",
    signupUrl: "https://www.trackingmore.com/register",
  },
  {
    id: "ship24",
    name: "Ship24",
    description: "Universal tracking with 1,400+ couriers. Great for SEA carriers.",
    docsUrl: "https://docs.ship24.com/",
    signupUrl: "https://app.ship24.com/register",
  },
  {
    id: "17track",
    name: "17Track",
    description: "Budget-friendly option covering 2,400+ carriers worldwide.",
    docsUrl: "https://api.17track.net/",
    signupUrl: "https://www.17track.net/en/apiDoc",
  },
  {
    id: "custom",
    name: "Custom REST API",
    description: "Connect your own tracking endpoint. Must return a compatible JSON response.",
    docsUrl: null,
    signupUrl: null,
  },
];

interface TrackingForm {
  provider: string;
  api_key: string;
  base_url: string;
  custom_headers: string;
}

export default function TrackingSettingsPage() {
  const supabase = createClient();
  const [form, setForm] = useState<TrackingForm>({
    provider: "aftership",
    api_key: "",
    base_url: "",
    custom_headers: "{}",
  });
  const [connected, setConnected] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [showCarriers, setShowCarriers] = useState(false);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("user_integrations")
        .select("credentials, is_active")
        .eq("user_id", user.id)
        .eq("provider", "tracking_api")
        .maybeSingle();
      if (data?.credentials) {
        const creds = data.credentials as unknown as TrackingForm;
        setForm({
          provider: creds.provider ?? "aftership",
          api_key: creds.api_key ? "••••••••••••••••" : "",
          base_url: creds.base_url ?? "",
          custom_headers: creds.custom_headers ?? "{}",
        });
        setConnected(data.is_active ?? false);
      }
    }
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSave() {
    if (!form.api_key || form.api_key.startsWith("••")) {
      toast.error("Please enter your API key");
      return;
    }
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }

    const { error } = await supabase.from("user_integrations").upsert(
      {
        user_id: user.id,
        provider: "tracking_api",
        credentials: form,
        is_active: true,
      } as never,
      { onConflict: "user_id,provider" }
    );

    setSaving(false);
    if (error) {
      toast.error(error.message);
    } else {
      setConnected(true);
      toast.success("Tracking API configuration saved");
    }
  }

  async function handleTest() {
    if (!form.api_key || form.api_key.startsWith("••")) {
      toast.error("Save your API key first before testing");
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/tracking/test-connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const result = await res.json() as { ok: boolean; message: string };
      setTestResult(result);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    } catch {
      setTestResult({ ok: false, message: "Network error" });
      toast.error("Test failed");
    } finally {
      setTesting(false);
    }
  }

  const selectedProvider = PROVIDERS.find((p) => p.id === form.provider);

  return (
    <div className="max-w-2xl space-y-5">
      <div className="flex items-center gap-3">
        <Link href="/dashboard/settings" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 transition-colors">
          <ArrowLeft className="w-4 h-4" /> Settings
        </Link>
      </div>

      <div className="crm-shell rounded-2xl p-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-50 flex items-center justify-center">
            <Truck className="w-5 h-5 text-sky-600" />
          </div>
          <div>
            <h1 className="crm-title text-2xl font-semibold text-slate-900">Shipping & Tracking</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Connect a courier tracking API to auto-fetch parcel status updates on your sales orders.
            </p>
          </div>
          {connected && <Badge className="ml-auto bg-green-100 text-green-700">Connected</Badge>}
        </div>
      </div>

      {/* Provider selection */}
      <Card>
        <CardHeader><CardTitle className="text-sm">Select Tracking API Provider</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 gap-2">
            {PROVIDERS.map((p) => (
              <button
                key={p.id}
                onClick={() => setForm((prev) => ({ ...prev, provider: p.id }))}
                className={`text-left flex items-start gap-3 p-3 rounded-xl border-2 transition-all ${
                  form.provider === p.id
                    ? "border-indigo-500 bg-indigo-50"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className={`mt-0.5 w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center ${
                  form.provider === p.id ? "border-indigo-500 bg-indigo-500" : "border-slate-300"
                }`}>
                  {form.provider === p.id && <div className="w-2 h-2 rounded-full bg-white" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm text-slate-900">{p.name}</span>
                    {p.signupUrl && (
                      <a
                        href={p.signupUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-xs text-indigo-600 hover:underline flex items-center gap-0.5"
                      >
                        Sign up <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {p.docsUrl && (
                      <a
                        href={p.docsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-xs text-slate-400 hover:text-slate-600 flex items-center gap-0.5"
                      >
                        Docs <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{p.description}</p>
                </div>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Credentials form */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">
            {selectedProvider?.name} Credentials
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label>API Key *</Label>
            <Input
              type="password"
              value={form.api_key}
              onChange={(e) => setForm((p) => ({ ...p, api_key: e.target.value }))}
              placeholder={
                form.provider === "aftership" ? "Your AfterShip API key" :
                form.provider === "trackingmore" ? "Your TrackingMore API key" :
                form.provider === "ship24" ? "Your Ship24 API key" :
                form.provider === "17track" ? "Your 17Track API token" :
                "Your API key / Bearer token"
              }
            />
            {selectedProvider?.docsUrl && (
              <p className="text-xs text-slate-400">
                Get your API key from the{" "}
                <a href={selectedProvider.docsUrl} target="_blank" rel="noopener noreferrer" className="text-indigo-500 hover:underline">
                  {selectedProvider.name} dashboard
                </a>
              </p>
            )}
          </div>

          {form.provider === "custom" && (
            <>
              <div className="space-y-1.5">
                <Label>Base URL *</Label>
                <Input
                  value={form.base_url}
                  onChange={(e) => setForm((p) => ({ ...p, base_url: e.target.value }))}
                  placeholder="https://your-tracking-api.com/track"
                />
                <p className="text-xs text-slate-400">
                  We will call: <code className="bg-slate-100 px-1 rounded">GET {"{base_url}"}?tracking_number=...&amp;carrier=...</code>
                </p>
              </div>
              <div className="space-y-1.5">
                <Label>Extra Headers (JSON)</Label>
                <Input
                  value={form.custom_headers}
                  onChange={(e) => setForm((p) => ({ ...p, custom_headers: e.target.value }))}
                  placeholder='{"X-Custom-Header": "value"}'
                />
              </div>
            </>
          )}

          {testResult && (
            <div className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm ${
              testResult.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
            }`}>
              {testResult.ok ? <Check className="h-4 w-4 flex-shrink-0" /> : null}
              {testResult.message}
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <Button onClick={handleSave} disabled={saving}>
              {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Saving...</> : <><Save className="w-4 h-4 mr-2" />Save</>}
            </Button>
            <Button variant="outline" onClick={handleTest} disabled={testing}>
              {testing ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Testing...</> : <><FlaskConical className="w-4 h-4 mr-2" />Test Connection</>}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Supported carriers */}
      <Card>
        <CardHeader>
          <button
            className="flex items-center justify-between w-full"
            onClick={() => setShowCarriers((v) => !v)}
          >
            <CardTitle className="text-sm">Supported Carriers Reference</CardTitle>
            {showCarriers ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
          </button>
        </CardHeader>
        {showCarriers && (
          <CardContent>
            <p className="text-xs text-slate-500 mb-3">
              Use the <strong>Carrier Code</strong> when adding tracking numbers to ensure the API looks up the correct carrier.
            </p>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left pb-2 text-xs font-medium text-slate-500">Carrier Name</th>
                  <th className="text-left pb-2 text-xs font-medium text-slate-500">Code</th>
                  <th className="text-left pb-2 text-xs font-medium text-slate-500">Region</th>
                </tr>
              </thead>
              <tbody>
                {COMMON_CARRIERS.map((c) => (
                  <tr key={c.code} className="border-b last:border-0">
                    <td className="py-2 text-slate-800">{c.name}</td>
                    <td className="py-2 font-mono text-xs text-indigo-600">{c.code}</td>
                    <td className="py-2 text-xs text-slate-500">{c.region}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        )}
      </Card>

      <div className="rounded-xl bg-slate-50 border border-slate-100 px-4 py-3 text-xs text-slate-500">
        <strong>How it works:</strong> After saving your API key, open any Sales Order, click &quot;Add Tracking&quot;, enter the tracking number and carrier. The system will call your tracking provider to fetch live shipment events and display them in a timeline. You can refresh status at any time with the Refresh button.
      </div>
    </div>
  );
}
