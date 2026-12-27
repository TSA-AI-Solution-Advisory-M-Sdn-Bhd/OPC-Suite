import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

/**
 * Per-user calendars (Google-Calendar style).
 *
 *   GET  /api/calendars   list calendars for the logged-in user
 *                         (auto-creates a default "My Calendar" the first time)
 *   POST /api/calendars   create a new calendar { name, color? }
 */

const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export async function GET() {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data: existing, error: listErr } = await supabase
    .from("user_calendars")
    .select("id, name, color, is_visible, is_default, created_at")
    .eq("user_id", user.id)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: true });

  if (listErr) return NextResponse.json({ error: listErr.message }, { status: 500 });

  // First-run: provision a default personal calendar so the user
  // immediately has somewhere to drop events into.
  if (!existing || existing.length === 0) {
    const { data: created, error: insErr } = await supabase
      .from("user_calendars")
      .insert({
        user_id: user.id,
        name: "My Calendar",
        color: "#1a73e8",
        is_visible: true,
        is_default: true,
      })
      .select("id, name, color, is_visible, is_default, created_at")
      .single();

    if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });
    return NextResponse.json({ calendars: created ? [created] : [] });
  }

  return NextResponse.json({ calendars: existing });
}

export async function POST(req: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const color = typeof body.color === "string" ? body.color : "#1a73e8";

  if (!name) return NextResponse.json({ error: "name is required" }, { status: 400 });
  if (name.length > 80) return NextResponse.json({ error: "name too long (max 80)" }, { status: 400 });
  if (!COLOR_RE.test(color)) {
    return NextResponse.json({ error: "color must be #RRGGBB" }, { status: 400 });
  }

  // Promote to default if the user has none yet.
  const { count } = await supabase
    .from("user_calendars")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);

  const { data, error } = await supabase
    .from("user_calendars")
    .insert({
      user_id: user.id,
      name,
      color,
      is_visible: true,
      is_default: (count ?? 0) === 0,
    })
    .select("id, name, color, is_visible, is_default, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
