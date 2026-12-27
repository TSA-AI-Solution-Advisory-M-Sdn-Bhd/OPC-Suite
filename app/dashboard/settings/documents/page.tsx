"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import {
  ArrowLeft, FileText, Save, Loader2, Check,
  HardDrive, FolderOpen, Bot, Link2,
} from "lucide-react";

interface DocSettings {
  max_file_size_mb: number;
  auto_rag_indexing: boolean;
  auto_link_receipts: boolean;
}

// Canonical categories — pinned by the doc_category CHECK constraint
// in migration 016. Listed here for display; not user-editable.
const BUILTIN_CATEGORIES: Array<{ label: string; description: string }> = [
  { label: "Receipt", description: "Purchase receipts and payment slips" },
  { label: "Customer Invoice", description: "Invoices issued to customers" },
  { label: "Supplier Invoice", description: "Invoices received from suppliers" },
  { label: "Contract", description: "Business contracts and agreements" },
  { label: "Quotation", description: "Price quotations and proposals" },
  { label: "Purchase Order", description: "Purchase order documents" },
  { label: "Delivery Order", description: "Delivery and shipping orders" },
  { label: "Report", description: "Business and financial reports" },
  { label: "Certificate", description: "Certificates and licenses" },
  { label: "Other", description: "Uncategorized documents" },
];

const defaults: DocSettings = {
  max_file_size_mb: 25,
  auto_rag_indexing: true,
  auto_link_receipts: true,
};

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
        checked ? "bg-blue-600" : "bg-slate-200"
      }`}
    >
      <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
        checked ? "translate-x-[18px]" : "translate-x-0.5"
      }`} />
    </button>
  );
}

export default function DocumentsSettingsPage() {
  const supabase = createClient();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [settings, setSettings] = useState<DocSettings>(defaults);
  const [storageUsed, setStorageUsed] = useState<number | null>(null);
  const [docCount, setDocCount] = useState<number | null>(null);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile } = await supabase
        .from("user_profiles")
        .select("document_settings")
        .eq("id", user.id)
        .single();

      if (profile?.document_settings) {
        const stored = profile.document_settings as Record<string, unknown>;
        setSettings({
          max_file_size_mb:
            typeof stored.max_file_size_mb === "number" && stored.max_file_size_mb > 0
              ? stored.max_file_size_mb
              : defaults.max_file_size_mb,
          auto_rag_indexing: stored.auto_rag_indexing !== false,
          auto_link_receipts: stored.auto_link_receipts !== false,
        });
      }

      const { count } = await supabase
        .from("documents")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id);
      setDocCount(count ?? 0);

      const { data: docs } = await supabase
        .from("documents")
        .select("size_bytes")
        .eq("user_id", user.id);
      if (docs) {
        const totalBytes = docs.reduce((s, d) => s + (d.size_bytes ?? 0), 0);
        setStorageUsed(totalBytes);
      }
    }
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSave() {
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }

    const { error } = await supabase
      .from("user_profiles")
      .upsert({ id: user.id, document_settings: settings } as never, { onConflict: "id" });

    setSaving(false);
    if (error) {
      toast.error(`Could not save: ${error.message}`);
      return;
    }
    toast.success("Document settings saved");
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  }

  function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="crm-shell rounded-2xl p-5">
        <Link href="/dashboard/settings" className="text-sm text-indigo-600 hover:underline flex items-center gap-1 mb-3">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Settings
        </Link>
        <h1 className="crm-title text-2xl font-semibold text-slate-900 flex items-center gap-2">
          <FileText className="h-6 w-6 text-sky-600" />
          Documents Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">Configure document management preferences</p>
      </div>

      {/* Storage Usage */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <HardDrive className="w-4 h-4" />
            Storage Usage
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-700">Total Documents</div>
              <div className="text-xs text-slate-500">Files uploaded to your account</div>
            </div>
            <Badge className="bg-slate-100 text-slate-700">
              {docCount !== null ? docCount : "—"}
            </Badge>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-700">Storage Used</div>
              <div className="text-xs text-slate-500">Total file size across all documents</div>
            </div>
            <Badge className="bg-slate-100 text-slate-700">
              {storageUsed !== null ? formatBytes(storageUsed) : "—"}
            </Badge>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-700">Max File Size</div>
              <div className="text-xs text-slate-500">Maximum upload size per file</div>
            </div>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                className="w-20 h-8 text-sm text-right"
                value={settings.max_file_size_mb}
                onChange={(e) =>
                  setSettings((p) => ({ ...p, max_file_size_mb: Number(e.target.value) || 25 }))
                }
                min={1}
                max={100}
              />
              <span className="text-xs text-slate-500">MB</span>
            </div>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-700">Supported Formats</div>
              <div className="text-xs text-slate-500">Accepted file types for upload</div>
            </div>
            <div className="text-xs text-slate-500">PDF, DOCX, XLSX, JPG, PNG, HEIC, CSV</div>
          </div>
        </CardContent>
      </Card>

      {/* Document Categories — built-in only (DB-enforced) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <FolderOpen className="w-4 h-4" />
            Document Categories
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-slate-500 mb-3">
            These are the built-in categories enforced by the database. Use folders or tags
            (in the Documents view) for finer-grained organisation.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {BUILTIN_CATEGORIES.map((cat) => (
              <div key={cat.label} className="flex items-start gap-2 py-1.5">
                <div className="mt-1 h-1.5 w-1.5 rounded-full bg-sky-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-700">{cat.label}</div>
                  <div className="text-xs text-slate-500">{cat.description}</div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Integration */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Link2 className="w-4 h-4" />
            Integration
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
                <Bot className="w-3.5 h-3.5 text-indigo-500" />
                AI Indexing (RAG)
              </div>
              <div className="text-xs text-slate-500">Automatically extract text and index documents for AI search</div>
            </div>
            <Toggle
              checked={settings.auto_rag_indexing}
              onChange={(v) => setSettings((p) => ({ ...p, auto_rag_indexing: v }))}
            />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-700">Auto-link Receipts</div>
              <div className="text-xs text-slate-500">Expense claim receipts are automatically saved to Documents</div>
            </div>
            <Toggle
              checked={settings.auto_link_receipts}
              onChange={(v) => setSettings((p) => ({ ...p, auto_link_receipts: v }))}
            />
          </div>
        </CardContent>
      </Card>

      <Button onClick={handleSave} disabled={saving}>
        {saving ? (
          <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Saving...</>
        ) : saved ? (
          <><Check className="w-4 h-4 mr-2" />Saved!</>
        ) : (
          <><Save className="w-4 h-4 mr-2" />Save Settings</>
        )}
      </Button>
    </div>
  );
}
