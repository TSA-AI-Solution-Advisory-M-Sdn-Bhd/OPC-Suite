"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Save, Globe, Sliders, ArrowLeft, Check, Key, Trash2, Zap, ShieldCheck, Database, MessageSquare } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  PROVIDER_MODELS,
  PROVIDER_INFO,
  ALL_PROVIDERS,
  type AIProviderName,
} from "@/lib/ai/models";
import { OpenRouterModelPicker } from "@/components/ai/OpenRouterModelPicker";

type ProviderName = AIProviderName;

const INTL_PROVIDERS = ALL_PROVIDERS.filter((p) => PROVIDER_INFO[p].group === "international");
const CHINA_PROVIDERS = ALL_PROVIDERS.filter((p) => PROVIDER_INFO[p].group === "china");

export default function AISettingsPage() {
  const supabase = createClient();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [settings, setSettings] = useState({
    lang_pref: "en",
    rag_top_k: "5",
    custom_ai_prompt: "",
  });

  const [provider, setProvider] = useState<ProviderName>("openai");
  const [apiKey, setApiKey] = useState("");
  const [modelPref, setModelPref] = useState("");
  const [useCustomModel, setUseCustomModel] = useState(false);
  const [keyStatus, setKeyStatus] = useState<{
    hasKey: boolean; provider: string; model: string; preview: string;
  } | null>(null);
  const [testingKey, setTestingKey] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [removingKey, setRemovingKey] = useState(false);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("user_profiles")
        .select("lang_pref, rag_top_k, custom_ai_prompt")
        .eq("id", user.id)
        .single();
      const profile = data as Record<string, unknown> | null;
      if (profile) setSettings((p) => ({
        ...p,
        lang_pref: (profile.lang_pref as string) ?? "en",
        rag_top_k: String((profile.rag_top_k as number) ?? 5),
        custom_ai_prompt: (profile.custom_ai_prompt as string) ?? "",
      }));

      const res = await fetch("/api/settings/ai-key");
      if (res.ok) {
        const ks = await res.json();
        setKeyStatus(ks);
        if (ks.hasKey) {
          const p = ks.provider as ProviderName;
          setProvider(p);
          setModelPref(ks.model || "");
          // If the saved model isn't in our curated list for this
          // provider, the user must have used the custom-model-ID
          // path (or the curated list shifted between releases).
          // Open the form in custom-input mode so they see the
          // actual saved slug instead of a silent fallback.
          const curated = PROVIDER_MODELS[p] ?? [];
          if (ks.model && !curated.some((m) => m.id === ks.model)) {
            setUseCustomModel(true);
          }
        }
      }
    }
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSaveSettings() {
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }
    await supabase
      .from("user_profiles")
      .upsert({
        id: user.id,
        lang_pref: settings.lang_pref,
        rag_top_k: parseInt(settings.rag_top_k) || 5,
        custom_ai_prompt: settings.custom_ai_prompt,
      }, { onConflict: "id" });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  }

  async function handleTestKey() {
    if (!apiKey.trim()) { toast.error("Please enter an API key"); return; }
    setTestingKey(true);
    try {
      const body = { provider, apiKey, model: modelPref || PROVIDER_MODELS[provider][0].id, testOnly: true };
      const res = await fetch("/api/settings/ai-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(`Connected — ${data.providerName || PROVIDER_INFO[provider].name}`);
      } else {
        toast.error(data.error || "Connection test failed");
      }
    } catch {
      toast.error("Failed to test connection");
    }
    setTestingKey(false);
  }

  async function handleSaveKey() {
    if (!apiKey.trim()) { toast.error("Please enter an API key"); return; }
    setSavingKey(true);
    try {
      const body = { provider, apiKey, model: modelPref || PROVIDER_MODELS[provider][0].id };
      const res = await fetch("/api/settings/ai-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success("API key saved! All AI features will now use your key.");
        setKeyStatus(data);
        setApiKey("");
      } else {
        toast.error(data.error || "Failed to save");
      }
    } catch {
      toast.error("Failed to save");
    }
    setSavingKey(false);
  }

  async function handleRemoveKey() {
    setRemovingKey(true);
    try {
      const res = await fetch("/api/settings/ai-key", { method: "DELETE" });
      if (res.ok) {
        toast.success("AI configuration removed.");
        setKeyStatus({ hasKey: false, provider: "openai", model: "", preview: "" });
        setApiKey("");
      } else {
        toast.error("Failed to remove");
      }
    } catch {
      toast.error("Failed to remove");
    }
    setRemovingKey(false);
  }

  const activeModels = PROVIDER_MODELS[provider] || [];
  const providerMeta = PROVIDER_INFO[provider];

  return (
    <div className="max-w-2xl space-y-5">
      <div className="flex items-center gap-3">
        <Link href="/dashboard/settings" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 transition-colors">
          <ArrowLeft className="w-4 h-4" />
          Settings
        </Link>
      </div>

      <div className="crm-shell rounded-2xl p-5">
        <h1 className="crm-title text-2xl font-semibold text-slate-900">AI Settings</h1>
        <p className="mt-1 text-sm text-slate-500">Configure your AI provider, API key, and language preferences</p>
      </div>

      {/* BYOK Section */}
      <Card className="border-2 border-indigo-200 rounded-2xl">
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <Key className="w-4 h-4 text-indigo-600" />
            Your AI API Key
            {keyStatus?.hasKey ? (
              <Badge className="bg-emerald-100 text-emerald-700 ml-2">Using own key</Badge>
            ) : (
              <Badge className="bg-amber-100 text-amber-700 ml-2">No API key set</Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {keyStatus?.hasKey && (
            <div className="rounded-xl border p-4 bg-emerald-50 border-emerald-200">
              <div className="flex items-center gap-3">
                <ShieldCheck className="h-5 w-5 flex-shrink-0 text-emerald-600" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-emerald-800">
                    Active: {PROVIDER_INFO[keyStatus.provider as ProviderName]?.name || keyStatus.provider}
                  </p>
                  <p className="text-xs text-emerald-600">
                    Key: {keyStatus.preview} · Model: {keyStatus.model}
                  </p>
                  {PROVIDER_INFO[keyStatus.provider as ProviderName]?.supportsEmbedding && (
                    <p className="text-xs text-emerald-500 mt-0.5 flex items-center gap-1">
                      <Database className="h-3 w-3" />
                      Embedding: {PROVIDER_INFO[keyStatus.provider as ProviderName]?.embeddingModel}
                    </p>
                  )}
                </div>
                <Button variant="outline" size="sm" onClick={handleRemoveKey} disabled={removingKey} className="text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200">
                  {removingKey ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                </Button>
              </div>
            </div>
          )}

          {/* Provider selection — International */}
          <div className="space-y-2">
            <Label className="text-slate-700 font-medium text-xs">International Providers</Label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {INTL_PROVIDERS.map((id) => {
                const p = PROVIDER_INFO[id];
                return (
                  <button
                    key={id}
                    onClick={() => { setProvider(id); setModelPref(""); setUseCustomModel(false); }}
                    className={`flex items-center gap-2 p-2.5 rounded-xl border-2 text-left transition-all ${
                      provider === id ? p.color : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <span className="text-base">{p.icon}</span>
                    <span className="text-xs font-medium text-slate-800 truncate">{p.name}</span>
                    {provider === id && <Check className="h-3 w-3 text-indigo-600 ml-auto flex-shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Provider selection — China */}
          <div className="space-y-2">
            <Label className="text-slate-700 font-medium text-xs">China Providers 中国服务商</Label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {CHINA_PROVIDERS.map((id) => {
                const p = PROVIDER_INFO[id];
                return (
                  <button
                    key={id}
                    onClick={() => { setProvider(id); setModelPref(""); setUseCustomModel(false); }}
                    className={`flex items-center gap-2 p-2.5 rounded-xl border-2 text-left transition-all ${
                      provider === id ? p.color : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <span className="text-base">{p.icon}</span>
                    <span className="text-xs font-medium text-slate-800 truncate">{p.name}</span>
                    {provider === id && <Check className="h-3 w-3 text-indigo-600 ml-auto flex-shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Model preference. Power-users can flip to "Custom model ID"
              to type any slug — particularly useful for OpenRouter, where
              the curated dropdown only covers ~25 of the 400+ available
              models. The freeform string is sent verbatim to the
              provider, so it's the user's responsibility to use a valid
              id (e.g. `mistralai/mixtral-8x22b-instruct` for OpenRouter). */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-slate-700 font-medium text-xs">Model</Label>
              <button
                type="button"
                onClick={() => setUseCustomModel((v) => !v)}
                className="text-[11px] text-indigo-600 hover:text-indigo-700 underline-offset-2 hover:underline"
              >
                {useCustomModel ? "← Pick from list" : "Custom model ID →"}
              </button>
            </div>
            {useCustomModel ? (
              <>
                <Input
                  value={modelPref}
                  onChange={(e) => setModelPref(e.target.value)}
                  placeholder={
                    provider === "openrouter"
                      ? "e.g. mistralai/mixtral-8x22b-instruct"
                      : `e.g. ${activeModels[0]?.id ?? "model-id"}`
                  }
                  className="w-full sm:w-96 font-mono text-xs"
                />
                <p className="text-[11px] text-slate-400">
                  {provider === "openrouter" ? (
                    <>
                      Browse the full catalogue at{" "}
                      <a
                        href="https://openrouter.ai/models"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-indigo-600 hover:underline"
                      >
                        openrouter.ai/models
                      </a>{" "}
                      and paste the slug here.
                    </>
                  ) : (
                    "Sent verbatim to the provider. Make sure the model ID is supported."
                  )}
                </p>
              </>
            ) : provider === "openrouter" ? (
              // OpenRouter has 28+ curated picks across 10+ vendors, which
              // overflows shadcn's <Select> badly. Use a search-and-pick
              // panel instead so users can jump to "claude" or "gemini"
              // in one keystroke.
              <OpenRouterModelPicker
                value={modelPref || activeModels[0]?.id || ""}
                onChange={setModelPref}
                models={activeModels}
              />
            ) : (
              <Select value={modelPref || activeModels[0]?.id} onValueChange={setModelPref}>
                <SelectTrigger className="w-full sm:w-72">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {activeModels.map((m) => (
                    <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <div className="flex items-center gap-3 mt-1">
              {providerMeta.supportsEmbedding ? (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-600">
                  <Database className="h-3 w-3" /> Embedding supported: {providerMeta.embeddingModel}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs text-amber-600">
                  <Database className="h-3 w-3" /> No embedding — will fallback to OpenAI embedding
                </span>
              )}
            </div>
          </div>

          {/* API Key input */}
          <div className="space-y-1.5">
            <Label className="text-slate-700 font-medium text-xs">API Key</Label>
            <Input
              type="password"
              placeholder={providerMeta.keyHint || `Paste your ${providerMeta.name} API key`}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
            <p className="text-xs text-slate-400">
              Your key is encrypted with AES-256 before storage. We never see or log it.
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleTestKey} disabled={testingKey || !apiKey.trim()}>
              {testingKey ? <><Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />Testing…</> : <><Zap className="h-3.5 w-3.5 mr-1.5" />Test Key</>}
            </Button>
            <Button onClick={handleSaveKey} disabled={savingKey || !apiKey.trim()} className="bg-indigo-600 hover:bg-indigo-700">
              {savingKey ? <><Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />Saving…</> : <><Save className="h-3.5 w-3.5 mr-1.5" />Save</>}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Language Card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2"><Globe className="w-4 h-4" />Language</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-1.5">
            <Label>AI Response Language</Label>
            <Select value={settings.lang_pref} onValueChange={(v) => setSettings((p) => ({ ...p, lang_pref: v }))}>
              <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="en">English</SelectItem>
                <SelectItem value="zh">中文 (Simplified)</SelectItem>
                <SelectItem value="ms">Bahasa Melayu</SelectItem>
                <SelectItem value="auto">Auto (match contact language)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Custom AI Prompts Card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2"><MessageSquare className="w-4 h-4" />Custom AI Prompt</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs text-slate-500">Customize how AI responds on your behalf. This prompt is appended to the AI&apos;s system instructions.</p>

          <div className="space-y-1.5">
            <Label>General AI Prompt</Label>
            <Textarea
              rows={4}
              placeholder="e.g. My company is XYZ Corp, we sell enterprise software. Always be professional and mention our 24/7 support..."
              value={settings.custom_ai_prompt}
              onChange={(e) => setSettings((p) => ({ ...p, custom_ai_prompt: e.target.value }))}
            />
          </div>
        </CardContent>
      </Card>

      {/* RAG Card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2"><Sliders className="w-4 h-4" />RAG Settings</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-1.5">
            <Label>Document Context Chunks (top-K)</Label>
            <Select value={settings.rag_top_k} onValueChange={(v) => setSettings((p) => ({ ...p, rag_top_k: v }))}>
              <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="3">3 chunks (faster)</SelectItem>
                <SelectItem value="5">5 chunks (balanced)</SelectItem>
                <SelectItem value="10">10 chunks (more context)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Button onClick={handleSaveSettings} disabled={saving}>
        {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Saving...</> : saved ? <><Check className="w-4 h-4 mr-2" />Saved!</> : <><Save className="w-4 h-4 mr-2" />Save AI Settings</>}
      </Button>
    </div>
  );
}
