import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const { data, error } = await supabase
    .from("documents")
    .select("*, contacts(name), sales_orders(order_number), suppliers(name), claims(claim_number)")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 });
  }

  const { data: urlData } = await supabase.storage
    .from("user-documents")
    .createSignedUrl(data.storage_path, 3600);
  return NextResponse.json({ ...data, download_url: urlData?.signedUrl ?? null });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const updates: Record<string, unknown> = {};
  if (body.folder_id !== undefined) updates.folder_id = body.folder_id || null;
  if (body.name) updates.name = body.name;
  if (body.doc_category) updates.doc_category = body.doc_category;
  if (body.description !== undefined) updates.description = body.description || null;
  if (body.tags) updates.tags = body.tags;

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No updates provided" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("documents")
    .update(updates)
    .eq("id", id)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const { data: doc, error: fetchError } = await supabase
    .from("documents")
    .select("storage_path, size_bytes")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (fetchError || !doc) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 });
  }

  await supabase.storage.from("user-documents").remove([doc.storage_path]);
  const { error: deleteError } = await supabase
    .from("documents")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }

  if (doc.size_bytes) {
    await supabase.rpc("increment_storage_used", { p_user_id: user.id, p_bytes: -(doc.size_bytes) });
  }

  return NextResponse.json({ success: true });
}
