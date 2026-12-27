import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body.name) updates.name = body.name.trim();
  if (body.color) updates.color = body.color;
  if (body.parent_id !== undefined) updates.parent_id = body.parent_id || null;

  const { data, error } = await supabase
    .from("document_folders")
    .update(updates)
    .eq("id", id)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { id } = await params;

  // Move child documents to root (null folder_id)
  await supabase
    .from("documents")
    .update({ folder_id: null })
    .eq("folder_id", id)
    .eq("user_id", user.id);

  const { error } = await supabase
    .from("document_folders")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
