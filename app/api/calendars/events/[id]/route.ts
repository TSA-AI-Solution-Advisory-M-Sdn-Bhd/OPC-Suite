import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

/**
 *   PATCH  /api/calendars/events/[id]    update event fields
 *   DELETE /api/calendars/events/[id]    delete event
 */

function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const t = Date.parse(value);
  return Number.isFinite(t);
}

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

  if (typeof body.title === "string") {
    const trimmed = body.title.trim();
    if (!trimmed) return NextResponse.json({ error: "title cannot be empty" }, { status: 400 });
    if (trimmed.length > 200) return NextResponse.json({ error: "title too long (max 200)" }, { status: 400 });
    updates.title = trimmed;
  }

  if ("description" in body) {
    updates.description = typeof body.description === "string" ? body.description : null;
  }
  if ("location" in body) {
    updates.location = typeof body.location === "string" ? body.location : null;
  }

  if ("start_at" in body) {
    if (!isIsoDate(body.start_at)) {
      return NextResponse.json({ error: "start_at must be an ISO timestamp" }, { status: 400 });
    }
    updates.start_at = body.start_at;
  }

  if ("end_at" in body) {
    if (body.end_at !== null && !isIsoDate(body.end_at)) {
      return NextResponse.json({ error: "end_at must be an ISO timestamp or null" }, { status: 400 });
    }
    updates.end_at = body.end_at;
  }

  if (
    "start_at" in updates && "end_at" in updates &&
    updates.end_at && new Date(updates.end_at as string).getTime() < new Date(updates.start_at as string).getTime()
  ) {
    return NextResponse.json({ error: "end_at must be >= start_at" }, { status: 400 });
  }

  if (typeof body.all_day === "boolean") updates.all_day = body.all_day;

  if (typeof body.calendar_id === "string" && body.calendar_id) {
    const { data: cal } = await supabase
      .from("user_calendars")
      .select("id")
      .eq("id", body.calendar_id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!cal) return NextResponse.json({ error: "Target calendar not found" }, { status: 404 });
    updates.calendar_id = body.calendar_id;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("user_calendar_events")
    .update(updates)
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id, calendar_id, title, description, location, start_at, end_at, all_day")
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

  const { error } = await supabase
    .from("user_calendar_events")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
