import { NextRequest, NextResponse } from "next/server";
import { embedContactNote } from "@/lib/openai/rag";
import { getUserOpenAIKey } from "@/lib/openai/client";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const contactId = searchParams.get("contact_id");
  const source = searchParams.get("source"); // 'user' | 'ai' | null (all)
  const search = searchParams.get("search")?.trim();

  let query = supabase
    .from("notes")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (contactId) query = query.eq("contact_id", contactId);
  if (source) query = (query as typeof query).eq("source", source);
  // Was accepted on the wire but never applied. `content` is the only free
  // text a note has — there is no title column.
  if (search) {
    query = query.ilike("content", `%${search.replace(/[%_,().]/g, "")}%`);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const payload = await request.json();
  const { contact_id, lead_id, deal_id, source = "user", note_type = "general" } = payload;
  // `body` and `text` are common aliases from API/agent callers; the column is
  // `content`.
  const content: string | undefined = payload.content ?? payload.body ?? payload.text;

  if (!content?.trim()) {
    return NextResponse.json({ error: "content is required" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("notes")
    .insert({
      user_id: user.id,
      content,
      contact_id: contact_id ?? null,
      lead_id: lead_id ?? null,
      deal_id: deal_id ?? null,
      source,
      note_type,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Auto-embed into RAG (fire and forget — don't block response)
  getUserOpenAIKey(user.id).then(key =>
    embedContactNote(key, data.id, user.id, content, contact_id, deal_id, lead_id)
  ).catch((err: unknown) => console.error("RAG embed failed:", err));

  return NextResponse.json(data, { status: 201 });
}
