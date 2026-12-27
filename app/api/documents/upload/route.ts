import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

// Built-in canonical categories. Users can extend this set via
// Settings → Documents (stored under `document_settings.categories`),
// and the upload route reads that list at request time so custom
// keys like `expense` or `name_card` are accepted.
const DEFAULT_DOC_CATEGORIES = [
  "receipt",
  "customer_invoice",
  "supplier_invoice",
  "contract",
  "quotation",
  "purchase_order",
  "delivery_order",
  "report",
  "certificate",
  "other",
] as const;

const FALLBACK_MAX_FILE_SIZE_MB = 25;
const HARD_CAP_MAX_FILE_SIZE_MB = 100;

export async function POST(req: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const formData = await req.formData();
  const file = formData.get("file") as File | null;
  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "File is required" }, { status: 400 });
  }

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("storage_quota_gb, storage_used_bytes, document_settings")
    .eq("id", user.id)
    .single();

  // Settings → Documents drives the per-user upload limit. Capped at
  // HARD_CAP_MAX_FILE_SIZE_MB on the server so a misconfigured value
  // can't bypass platform limits.
  const docSettings = (profile?.document_settings ?? null) as Record<string, unknown> | null;
  const requestedLimitMb = Number(docSettings?.max_file_size_mb);
  const limitMb = Number.isFinite(requestedLimitMb) && requestedLimitMb > 0
    ? Math.min(requestedLimitMb, HARD_CAP_MAX_FILE_SIZE_MB)
    : FALLBACK_MAX_FILE_SIZE_MB;
  const maxBytes = limitMb * 1024 * 1024;
  if (file.size > maxBytes) {
    return NextResponse.json(
      { error: `File size must be under ${limitMb} MB (configured in Settings → Documents)` },
      { status: 400 },
    );
  }

  // The `doc_category` column has a Postgres CHECK constraint that
  // locks accepted values to the canonical defaults (see migration
  // 016). Custom-category UX in Settings → Documents is a display-
  // only convenience (used for filtering and labelling rows in the
  // Documents view) — uploaded rows must still pick one of the
  // canonical keys to satisfy the DB.
  const allowedCategories: ReadonlySet<string> = new Set<string>(DEFAULT_DOC_CATEGORIES);

  {
    const quotaBytes = (profile?.storage_quota_gb ?? 5) * 1024 * 1024 * 1024;
    const usedBytes = profile?.storage_used_bytes ?? 0;

    if (usedBytes + file.size > quotaBytes) {
      const usedGB = (usedBytes / (1024 * 1024 * 1024)).toFixed(2);
      const quotaGB = profile?.storage_quota_gb ?? 5;
      return NextResponse.json(
        {
          error: `Storage quota exceeded. You are using ${usedGB} GB of ${quotaGB} GB. Delete unused files to free up space.`,
          code: "STORAGE_QUOTA_EXCEEDED",
        },
        { status: 413 }
      );
    }
  }

  const category = (formData.get("category") as string) || "other";
  const description = (formData.get("description") as string) || null;
  const contactId = (formData.get("contact_id") as string) || null;
  const orderId = (formData.get("order_id") as string) || null;
  const supplierId = (formData.get("supplier_id") as string) || null;
  const claimId = (formData.get("claim_id") as string) || null;
  const purchaseId = (formData.get("purchase_id") as string) || null;
  const folderId = (formData.get("folder_id") as string) || null;
  const tagsRaw = (formData.get("tags") as string) || "";
  const tags = tagsRaw
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  const validCategory = allowedCategories.has(category) ? category : "other";

  const ext = file.name.split(".").pop() || "bin";
  const path = `${user.id}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;

  const { error: storageError } = await supabase.storage
    .from("user-documents")
    .upload(path, file, { contentType: file.type });

  if (storageError) {
    return NextResponse.json({ error: storageError.message }, { status: 500 });
  }

  const { data: signedData } = await supabase.storage.from("user-documents").createSignedUrl(path, 86400);
  const fileUrl = signedData?.signedUrl || path;

  const { data: doc, error: dbError } = await supabase
    .from("documents")
    .insert({
      user_id: user.id,
      contact_id: contactId || null,
      deal_id: null,
      lead_id: null,
      name: file.name,
      file_type: file.type,
      storage_path: path,
      size_bytes: file.size,
      embedded: false,
      doc_category: validCategory,
      description: description || null,
      order_id: orderId || null,
      claim_id: claimId || null,
      supplier_id: supplierId || null,
      purchase_id: purchaseId || null,
      folder_id: folderId || null,
      tags: tags.length > 0 ? tags : [],
    })
    .select()
    .single();

  if (dbError) {
    await supabase.storage.from("user-documents").remove([path]);
    return NextResponse.json({ error: dbError.message }, { status: 500 });
  }

  // Update storage usage counter
  await supabase.rpc("increment_storage_used", { p_user_id: user.id, p_bytes: file.size });

  return NextResponse.json({ ...doc, file_url: fileUrl }, { status: 201 });
}
