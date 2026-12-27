"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ArrowLeft, Upload, FileText, Trash2,
  Download, X, Loader2, Pencil, Save
} from "lucide-react";
import { toast } from "sonner";

interface Brochure {
  id: string;
  name: string;
  file_url: string | null;
  storage_path: string;
  file_type: string | null;
  size_bytes: number | null;
  created_at: string;
}

interface ProductDetailViewProps {
  product: {
    id: string;
    name: string;
    sku: string | null;
    category: string | null;
    price: number | null;
    currency: string;
    description: string | null;
    specifications: string | null;
    photos: string[];
    is_active: boolean;
  };
  initialBrochures: Brochure[];
}

export function ProductDetailView({ product, initialBrochures }: ProductDetailViewProps) {
  const router = useRouter();
  const [brochures, setBrochures] = useState<Brochure[]>(initialBrochures);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    name: product.name,
    sku: product.sku ?? "",
    category: product.category ?? "",
    price: product.price != null ? String(product.price) : "",
    currency: product.currency,
    description: product.description ?? "",
    specifications: product.specifications ?? "",
    is_active: product.is_active,
  });

  async function handleSaveProduct() {
    if (!editForm.name.trim()) {
      toast.error("Product name is required");
      return;
    }
    setSaving(true);
    const res = await fetch(`/api/products/${product.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: editForm.name,
        sku: editForm.sku || null,
        category: editForm.category || null,
        price: editForm.price ? parseFloat(editForm.price) : null,
        currency: editForm.currency,
        description: editForm.description || null,
        specifications: editForm.specifications || null,
        is_active: editForm.is_active,
      }),
    });
    if (res.ok) {
      toast.success("Product updated");
      setEditing(false);
      router.refresh();
    } else {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error || "Failed to save");
    }
    setSaving(false);
  }

  async function handleUpload(file: File) {
    setUploading(true);
    try {
      // Get signed upload URL
      const res = await fetch(`/api/products/${product.id}/brochures/upload-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, contentType: file.type }),
      });

      if (!res.ok) {
        const err = await res.json();
        toast.error(`Upload URL failed: ${err.error}`);
        return;
      }

      const { signedUrl, path, publicUrl } = await res.json();

      // Upload to Supabase Storage
      const uploadRes = await fetch(signedUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });

      if (!uploadRes.ok) {
        toast.error("Upload to storage failed");
        return;
      }

      // Save record in DB
      const saveRes = await fetch(`/api/products/${product.id}/brochures`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: file.name,
          storage_path: path,
          file_url: publicUrl,
          file_type: file.type,
          size_bytes: file.size,
        }),
      });

      if (saveRes.ok) {
        const newBrochure = await saveRes.json();
        setBrochures([newBrochure, ...brochures]);
        toast.success("Brochure uploaded successfully");
      }
    } catch {
      toast.error("Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(brochureId: string) {
    const res = await fetch(`/api/products/${product.id}/brochures/${brochureId}`, { method: "DELETE" });
    if (res.ok) {
      setBrochures(brochures.filter(b => b.id !== brochureId));
      toast.success("Brochure deleted");
    }
  }

  function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="sm">
            <Link href="/dashboard/products">
              <ArrowLeft className="h-4 w-4 mr-1" />
              Products
            </Link>
          </Button>
          <h1 className="text-xl font-bold text-slate-900">{product.name}</h1>
          <Badge variant={product.is_active ? "default" : "secondary"} className={product.is_active ? "bg-green-100 text-green-700" : ""}>
            {product.is_active ? "Active" : "Inactive"}
          </Badge>
        </div>
        {!editing ? (
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setEditing(true)}>
            <Pencil className="h-3.5 w-3.5" /> Edit
          </Button>
        ) : (
          <div className="flex gap-2">
            <Button size="sm" className="gap-1.5" onClick={handleSaveProduct} disabled={saving}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setEditing(false)} disabled={saving}>
              <X className="h-3.5 w-3.5 mr-1" /> Cancel
            </Button>
          </div>
        )}
      </div>

      {product.photos.length > 0 && (
        <div className="flex gap-3 overflow-x-auto">
          {product.photos.map((url: string, i: number) => (
            <img key={i} src={url} alt={product.name} className="h-48 w-auto rounded-lg object-cover border border-slate-200 flex-shrink-0" />
          ))}
        </div>
      )}

      {editing ? (
        <Card className="border-slate-200">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-1.5">
              <Pencil className="w-4 h-4 text-slate-400" /> Edit Product
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Product Name *</Label>
                <Input value={editForm.name} onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))} />
              </div>
              <div>
                <Label className="text-xs">SKU</Label>
                <Input value={editForm.sku} onChange={(e) => setEditForm((p) => ({ ...p, sku: e.target.value }))} placeholder="e.g. PROD-001" />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label className="text-xs">Price</Label>
                <Input type="number" step="0.01" min="0" value={editForm.price} onChange={(e) => setEditForm((p) => ({ ...p, price: e.target.value }))} />
              </div>
              <div>
                <Label className="text-xs">Currency</Label>
                <Input value={editForm.currency} onChange={(e) => setEditForm((p) => ({ ...p, currency: e.target.value }))} />
              </div>
              <div>
                <Label className="text-xs">Category</Label>
                <Input value={editForm.category} onChange={(e) => setEditForm((p) => ({ ...p, category: e.target.value }))} />
              </div>
            </div>
            <div>
              <Label className="text-xs">Description</Label>
              <Textarea value={editForm.description} onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))} rows={3} />
            </div>
            <div>
              <Label className="text-xs">Specifications</Label>
              <Textarea value={editForm.specifications} onChange={(e) => setEditForm((p) => ({ ...p, specifications: e.target.value }))} rows={3} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={editForm.is_active} onChange={(e) => setEditForm((p) => ({ ...p, is_active: e.target.checked }))} className="rounded" />
              Active
            </label>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-slate-200">
          <CardContent className="p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              {product.price && (
                <div>
                  <p className="text-xs text-slate-500">Price</p>
                  <p className="font-bold text-slate-900">{product.currency} {Number(product.price).toLocaleString()}</p>
                </div>
              )}
              {product.sku && <div><p className="text-xs text-slate-500">SKU</p><p className="font-medium text-slate-800">{product.sku}</p></div>}
              {product.category && <div><p className="text-xs text-slate-500">Category</p><p className="font-medium text-slate-800">{product.category}</p></div>}
            </div>
            {product.description && (
              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-1">Description</h3>
                <p className="text-sm text-slate-600 whitespace-pre-wrap">{product.description}</p>
              </div>
            )}
            {product.specifications && (
              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-1">Specifications</h3>
                <p className="text-sm text-slate-600 whitespace-pre-wrap">{product.specifications}</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Brochures Section */}
      <Card className="border-slate-200">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <FileText className="h-4 w-4 text-indigo-600" />
              Brochures & Catalogs
            </CardTitle>
            <Button
              size="sm"
              variant="outline"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
            >
              {uploading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
              {uploading ? "Uploading..." : "Upload Brochure"}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.docx,.pptx,.jpg,.jpeg,.png"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleUpload(file);
                e.target.value = "";
              }}
            />
          </div>
        </CardHeader>
        <CardContent className="p-4 pt-0">
          {brochures.length === 0 ? (
            <div className="text-center py-8">
              <FileText className="h-8 w-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm text-slate-400">No brochures yet — upload a PDF or image</p>
            </div>
          ) : (
            <div className="space-y-2">
              {brochures.map((brochure) => (
                <div
                  key={brochure.id}
                  className="flex items-center gap-3 p-3 rounded-lg border border-slate-100 hover:bg-slate-50 transition-colors"
                >
                  <FileText className="h-5 w-5 text-slate-400 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{brochure.name}</p>
                    <p className="text-xs text-slate-400">{formatBytes(brochure.size_bytes ?? 0)}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    {brochure.file_url && (
                      <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                        <a href={brochure.file_url} target="_blank" rel="noopener noreferrer" download>
                          <Download className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-red-400 hover:text-red-600"
                      onClick={() => handleDelete(brochure.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

    </div>
  );
}
