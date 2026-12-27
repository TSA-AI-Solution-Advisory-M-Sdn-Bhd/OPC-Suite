import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

const DOC_CATEGORIES = [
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

export async function GET(req: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get("page") || "1");
  const limit = Math.min(parseInt(searchParams.get("limit") || "20"), 100);
  const offset = (page - 1) * limit;
  const category = searchParams.get("category");
  const search = searchParams.get("search")?.trim();
  const tag = searchParams.get("tag")?.trim();
  const folderId = searchParams.get("folder_id");
  const contactId = searchParams.get("contact_id");

  let query = supabase
    .from("documents")
    .select("*", { count: "exact" })
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (category && DOC_CATEGORIES.includes(category as (typeof DOC_CATEGORIES)[number])) {
    query = query.eq("doc_category", category);
  }

  if (search) {
    query = query.or(`name.ilike.%${search}%,description.ilike.%${search}%`);
  }

  if (tag) {
    query = query.contains("tags", [tag]);
  }

  // Was accepted on the wire but never applied.
  if (contactId) {
    query = query.eq("contact_id", contactId);
  }

  if (folderId === "root") {
    query = query.is("folder_id", null);
  } else if (folderId) {
    query = query.eq("folder_id", folderId);
  }

  const { data, error, count } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ data: data ?? [], count: count ?? 0, page, limit });
}

/**
 * Register a document whose bytes are already in storage.
 *
 * Pairs with POST /api/documents/upload-url: get a signed URL, PUT the file,
 * then call this to create the row. Exists because /api/documents/upload is
 * multipart-only and `storage_path` is NOT NULL, which together left JSON
 * callers with no way to add a document at all.
 */
export async function POST(req: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = (await req.json()) as Record<string, unknown>;

  const WRITABLE = new Set([
    "name", "storage_path", "description", "category", "doc_category", "tags",
    "file_type", "size_bytes", "folder_id",
    "contact_id", "deal_id", "lead_id", "supplier_id", "order_id", "purchase_id", "claim_id",
  ]);
  const unknown = Object.keys(body).filter((k) => !WRITABLE.has(k));
  if (unknown.length > 0) {
    return NextResponse.json(
      { error: `Unknown or read-only fields: ${unknown.join(", ")}` },
      { status: 400 }
    );
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const storagePath = typeof body.storage_path === "string" ? body.storage_path.trim() : "";
  if (!name) return NextResponse.json({ error: "name is required" }, { status: 400 });
  if (!storagePath) {
    return NextResponse.json(
      { error: "storage_path is required — call POST /api/documents/upload-url first, then PUT the file to the signed URL." },
      { status: 400 }
    );
  }

  // The path is namespaced per user by upload-url; refuse anything pointing
  // outside the caller's own prefix so a document cannot be attached to
  // someone else's stored file.
  if (!storagePath.startsWith(`${user.id}/`)) {
    return NextResponse.json(
      { error: "storage_path must be inside your own storage prefix" },
      { status: 400 }
    );
  }

  const category = (body.doc_category ?? body.category) as string | undefined;
  if (category && !DOC_CATEGORIES.includes(category as (typeof DOC_CATEGORIES)[number])) {
    return NextResponse.json(
      { error: `Unknown category. Use one of: ${DOC_CATEGORIES.join(", ")}` },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("documents")
    .insert({
      user_id: user.id,
      name,
      storage_path: storagePath,
      description: (body.description as string | undefined) ?? null,
      doc_category: category ?? null,
      tags: (body.tags as string[] | undefined) ?? null,
      file_type: (body.file_type as string | undefined) ?? null,
      size_bytes: body.size_bytes == null ? null : Number(body.size_bytes),
      folder_id: (body.folder_id as string | undefined) ?? null,
      contact_id: (body.contact_id as string | undefined) ?? null,
      deal_id: (body.deal_id as string | undefined) ?? null,
      lead_id: (body.lead_id as string | undefined) ?? null,
      supplier_id: (body.supplier_id as string | undefined) ?? null,
      order_id: (body.order_id as string | undefined) ?? null,
      purchase_id: (body.purchase_id as string | undefined) ?? null,
      claim_id: (body.claim_id as string | undefined) ?? null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
