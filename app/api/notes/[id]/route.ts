import { NextRequest, NextResponse } from "next/server";
import { embedContactNote } from "@/lib/openai/rag";
import { getUserOpenAIKey } from "@/lib/openai/client";
import { getAdminClient } from "@/lib/supabase/admin";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { content, note_type, contact_id } = body;

  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (content !== undefined) payload.content = content;
  if (note_type !== undefined) payload.note_type = note_type;
  if (contact_id !== undefined) payload.contact_id = contact_id;

  const { data, error } = await supabase
    .from("notes")
    .update(payload)
    .eq("id", id)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error || !data) return NextResponse.json({ error: error?.message ?? "Not found" }, { status: 500 });

  // Re-embed on content update
  if (content) {
    getUserOpenAIKey(user.id).then(key =>
      embedContactNote(key, id, user.id, content, data.contact_id ?? undefined, data.deal_id ?? undefined, data.lead_id ?? undefined)
    ).catch((err: unknown) => console.error("RAG re-embed failed:", err));
  }

  return NextResponse.json(data);
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  // Remove RAG chunks first
  const admin = getAdminClient();
  await admin.from("document_chunks").delete().eq("metadata->>note_id", id);

  const { error } = await supabase
    .from("notes")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return new NextResponse(null, { status: 204 });
}
