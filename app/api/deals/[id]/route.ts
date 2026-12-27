import { NextRequest, NextResponse } from "next/server";
import { resolveDealStage } from "@/lib/crm/pipelineStages";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("deals")
    .select("*, contacts(name, email, company)")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error || !data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(data);
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();

  const ALLOWED_FIELDS = [
    "title", "contact_id", "stage_id", "pipeline_id", "value", "currency",
    "expected_close_date", "probability", "status", "notes", "description",
  ];
  const updates: Record<string, unknown> = {};
  for (const key of ALLOWED_FIELDS) {
    if (key in body) updates[key] = body[key];
  }

  // Accept a stage *name* the way create does, so agents can say
  // `stage: "Negotiation"` without first looking up the board's UUIDs.
  if (!updates.stage_id && typeof body.stage === "string") {
    const resolved = await resolveDealStage(supabase, user.id, undefined, body.stage, {
      fallbackToFirst: false,
    });
    if (resolved.error) {
      return NextResponse.json({ error: resolved.error }, { status: 400 });
    }
    if (resolved.stageId) updates.stage_id = resolved.stageId;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  // The updated_at trigger is not guaranteed to be present on every deployed
  // environment, so stamp it here too — callers rely on it to detect changes.
  updates.updated_at = new Date().toISOString();

  const { data, error } = await supabase
    .from("deals")
    .update(updates)
    .eq("id", id)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { error } = await supabase
    .from("deals")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
