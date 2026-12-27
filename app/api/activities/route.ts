import { NextRequest, NextResponse } from "next/server";
import { embedContactActivity } from "@/lib/openai/rag";
import { getUserOpenAIKey } from "@/lib/openai/client";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const contactId = searchParams.get("contact_id");
  const dealId = searchParams.get("deal_id");
  const type = searchParams.get("type");
  const status = searchParams.get("status");
  const limit = parseInt(searchParams.get("limit") ?? "50");

  let query = supabase
    .from("activities")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (contactId) query = query.eq("contact_id", contactId);
  // These three were accepted on the wire but never applied, so callers
  // filtering by type or status silently got the unfiltered list back.
  if (dealId) query = query.eq("deal_id", dealId);
  if (type) query = query.eq("type", type);
  if (status) query = query.eq("status", status);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { type, title, description, contact_id, deal_id, scheduled_at, due_date, priority, status } = body;

  if (!type || !title) {
    return NextResponse.json({ error: "type and title are required" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("activities")
    .insert({
      user_id: user.id,
      type,
      title,
      description: description ?? null,
      contact_id: contact_id ?? null,
      deal_id: deal_id ?? null,
      scheduled_at: scheduled_at ?? null,
      due_date: due_date ?? null,
      priority: priority ?? "medium",
      status: status ?? "pending",
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Auto-embed activity into RAG
  const activityText = `Activity: ${title}${description ? `. ${description}` : ""}`;
  getUserOpenAIKey(user.id).then(key =>
    embedContactActivity(key, data.id, user.id, activityText, contact_id, deal_id)
  ).catch((err: unknown) => console.error("Activity RAG embed failed:", err));

  return NextResponse.json(data, { status: 201 });
}
