import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

/**
 * Two-step document upload for API and MCP callers.
 *
 * `/api/documents/upload` takes multipart/form-data, which JSON-only callers —
 * every MCP client — cannot produce. And `documents.storage_path` is NOT NULL,
 * so a row cannot be registered without a file behind it.
 *
 * This mirrors the pattern already used for product brochures: ask for a
 * signed URL, PUT the bytes straight to storage, then register the row with
 * POST /api/documents. The bytes never pass through the model.
 */
const DOC_CATEGORIES = [
  "receipt", "customer_invoice", "supplier_invoice", "contract", "quotation",
  "purchase_order", "delivery_order", "report", "certificate", "other",
];

export async function POST(request: NextRequest) {
  const guard = await requireScope(request, "documents.write");
  if (guard) return guard;
  const { user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const filename = typeof body?.filename === "string" ? body.filename.trim() : "";
  if (!filename) {
    return NextResponse.json({ error: "filename is required" }, { status: 400 });
  }
  if (body.category && !DOC_CATEGORIES.includes(body.category)) {
    return NextResponse.json(
      { error: `Unknown category. Use one of: ${DOC_CATEGORIES.join(", ")}` },
      { status: 400 }
    );
  }

  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storagePath = `${user.id}/${Date.now()}_${safeName}`;

  const admin = getAdminClient();
  let signed = await admin.storage.from("user-documents").createSignedUploadUrl(storagePath);
  if (signed.error) {
    await admin.storage.createBucket("user-documents", { public: false });
    signed = await admin.storage.from("user-documents").createSignedUploadUrl(storagePath);
    if (signed.error) {
      return NextResponse.json({ error: signed.error.message }, { status: 500 });
    }
  }

  return NextResponse.json({
    signed_url: signed.data.signedUrl,
    token: signed.data.token,
    storage_path: storagePath,
    next_step:
      "PUT the file bytes to signed_url, then POST /api/documents with { name, storage_path, size_bytes } to register it.",
  });
}
