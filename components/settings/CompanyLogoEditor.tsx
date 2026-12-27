"use client";

import { useState, useRef, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { Upload, Trash2, ImageIcon, Loader2 } from "lucide-react";
import { invalidateCompanyInfoCache } from "@/hooks/useCompanyInfo";

interface Props {
  initialUrl: string | null;
  /** Fires after a successful upload or removal so parent can sync local state. */
  onSaved?: (url: string | null) => void;
  /** Card title; defaults to "Company Logo". */
  title?: string;
  /** Optional helper text under the title. */
  description?: string;
  /** Render without the surrounding Card chrome (for inline embedding). */
  bare?: boolean;
}

const MAX_BYTES = 2 * 1024 * 1024;
const BUCKET = "company-assets";
// 10-year signed URL keeps the logo accessible from public PDFs without needing
// a refresh job. The bucket is private but the path is unguessable per-user.
const SIGNED_URL_TTL_SECONDS = 60 * 60 * 24 * 365 * 10;

export function CompanyLogoEditor({
  initialUrl,
  onSaved,
  title = "Company Logo",
  description,
  bare = false,
}: Props) {
  const supabase = createClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState<string | null>(initialUrl);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setUrl(initialUrl);
  }, [initialUrl]);

  async function uploadFile(file: File) {
    if (file.size > MAX_BYTES) {
      toast.error("Logo must be under 2 MB");
      return;
    }
    if (!file.type.startsWith("image/")) {
      toast.error("Please upload an image file");
      return;
    }

    setBusy(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const ext = file.name.split(".").pop() || "png";
      const storagePath = `${user.id}/logo_${Date.now()}.${ext}`;

      const { error: upErr } = await supabase.storage
        .from(BUCKET)
        .upload(storagePath, file, { upsert: true });
      if (upErr) throw new Error("Upload failed: " + upErr.message);

      const { data: signed } = await supabase.storage
        .from(BUCKET)
        .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);
      const newUrl = signed?.signedUrl ?? null;
      if (!newUrl) throw new Error("Could not create signed URL");

      // Persist only the logo field — never touch other company_* columns so
      // that consumers (Letterhead, Quotation Templates, etc.) cannot
      // accidentally overwrite each other's fields.
      const { error: updErr } = await supabase
        .from("user_profiles")
        .update({ company_logo_url: newUrl })
        .eq("id", user.id);
      if (updErr) throw updErr;

      setUrl(newUrl);
      invalidateCompanyInfoCache();
      onSaved?.(newUrl);
      toast.success("Logo updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to upload logo");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function removeLogo() {
    setBusy(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { error } = await supabase
        .from("user_profiles")
        .update({ company_logo_url: null })
        .eq("id", user.id);
      if (error) throw error;

      setUrl(null);
      invalidateCompanyInfoCache();
      onSaved?.(null);
      toast.success("Logo removed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove logo");
    } finally {
      setBusy(false);
    }
  }

  function onPick() {
    if (!busy) inputRef.current?.click();
  }

  const body = (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) uploadFile(file);
        }}
      />
      {url ? (
        <div className="flex items-center gap-4">
          <div className="w-24 h-24 rounded-xl border-2 border-slate-200 overflow-hidden bg-white flex items-center justify-center p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt="Company logo"
              className="max-h-full max-w-full object-contain"
            />
          </div>
          <div className="space-y-2">
            <Button variant="outline" size="sm" onClick={onPick} disabled={busy}>
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5 mr-1.5" />
              )}
              Change Logo
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-red-500 hover:text-red-700"
              onClick={removeLogo}
              disabled={busy}
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Remove
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={onPick}
          disabled={busy}
          className="w-full flex items-center gap-3 p-6 rounded-xl border-2 border-dashed border-slate-300 hover:border-indigo-400 hover:bg-indigo-50 transition-all text-left disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <div className="w-14 h-14 rounded-lg bg-slate-100 flex items-center justify-center">
            {busy ? (
              <Loader2 className="h-6 w-6 text-slate-400 animate-spin" />
            ) : (
              <ImageIcon className="h-7 w-7 text-slate-400" />
            )}
          </div>
          <div>
            <div className="font-medium text-slate-700">Upload company logo</div>
            <div className="text-xs text-slate-400 mt-0.5">
              PNG, JPG or SVG — max 2 MB. Recommended: 400×120 px.
            </div>
          </div>
          <Upload className="h-5 w-5 text-slate-400 ml-auto" />
        </button>
      )}
    </>
  );

  if (bare) return body;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm flex items-center gap-2">
          <ImageIcon className="w-4 h-4" /> {title}
        </CardTitle>
        {description ? (
          <p className="text-xs text-slate-400 mt-1">{description}</p>
        ) : null}
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
