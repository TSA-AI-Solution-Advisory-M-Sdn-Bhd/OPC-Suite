import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

/**
 *   PATCH  /api/calendars/[id]   update name / color / is_visible / is_default
 *   DELETE /api/calendars/[id]   delete calendar (events cascade)
 *
 * Notes:
 *   - The default calendar cannot be deleted (would orphan the default).
 *     Promote another one to default first, then delete the old one.
 */

const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};

  if (typeof body.name === "string") {
    const trimmed = body.name.trim();
    if (!trimmed) return NextResponse.json({ error: "name cannot be empty" }, { status: 400 });
    if (trimmed.length > 80) return NextResponse.json({ error: "name too long (max 80)" }, { status: 400 });
    updates.name = trimmed;
  }

  if (typeof body.color === "string") {
    if (!COLOR_RE.test(body.color)) {
      return NextResponse.json({ error: "color must be #RRGGBB" }, { status: 400 });
    }
    updates.color = body.color;
  }

  if (typeof body.is_visible === "boolean") updates.is_visible = body.is_visible;

  if (typeof body.is_default === "boolean" && body.is_default === true) {
    // Promoting to default: demote whatever is currently default first
    // (the unique partial index forbids two defaults per user).
    await supabase
      .from("user_calendars")
      .update({ is_default: false })
      .eq("user_id", user.id)
      .eq("is_default", true);
    updates.is_default = true;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("user_calendars")
    .update(updates)
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id, name, color, is_visible, is_default, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(data);
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data: cal, error: getErr } = await supabase
    .from("user_calendars")
    .select("id, is_default")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (getErr) return NextResponse.json({ error: getErr.message }, { status: 500 });
  if (!cal) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (cal.is_default) {
    return NextResponse.json(
      { error: "Cannot delete the default calendar. Promote another one first." },
      { status: 400 }
    );
  }

  const { error } = await supabase
    .from("user_calendars")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
