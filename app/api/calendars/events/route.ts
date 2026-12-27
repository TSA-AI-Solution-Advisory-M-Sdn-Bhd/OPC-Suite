import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

/**
 *   POST /api/calendars/events   create a user calendar event
 *
 * Body:
 *   {
 *     calendar_id?: string,     // optional — defaults to the user's default calendar
 *     title: string,
 *     description?: string,
 *     location?: string,
 *     start_at: string,         // ISO timestamp
 *     end_at?: string | null,
 *     all_day?: boolean
 *   }
 */

function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const t = Date.parse(value);
  return Number.isFinite(t);
}

export async function POST(req: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) return NextResponse.json({ error: "title is required" }, { status: 400 });
  if (title.length > 200) return NextResponse.json({ error: "title too long (max 200)" }, { status: 400 });

  if (!isIsoDate(body.start_at)) {
    return NextResponse.json({ error: "start_at must be an ISO timestamp" }, { status: 400 });
  }
  if (body.end_at != null && !isIsoDate(body.end_at)) {
    return NextResponse.json({ error: "end_at must be an ISO timestamp or null" }, { status: 400 });
  }
  if (body.end_at && new Date(body.end_at as string).getTime() < new Date(body.start_at).getTime()) {
    return NextResponse.json({ error: "end_at must be >= start_at" }, { status: 400 });
  }

  // Resolve target calendar — explicit calendar_id wins, otherwise fall back
  // to the user's default calendar (creating one if they have none).
  let calendarId: string | null =
    typeof body.calendar_id === "string" && body.calendar_id ? body.calendar_id : null;

  if (calendarId) {
    const { data: cal } = await supabase
      .from("user_calendars")
      .select("id")
      .eq("id", calendarId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!cal) return NextResponse.json({ error: "Calendar not found" }, { status: 404 });
  } else {
    const { data: def } = await supabase
      .from("user_calendars")
      .select("id")
      .eq("user_id", user.id)
      .eq("is_default", true)
      .maybeSingle();

    if (def) {
      calendarId = def.id;
    } else {
      // No default — create the personal one on the fly so /api/calendars
      // doesn't have to be hit first for a new account to post an event.
      const { data: created, error: insErr } = await supabase
        .from("user_calendars")
        .insert({
          user_id: user.id,
          name: "My Calendar",
          color: "#1a73e8",
          is_visible: true,
          is_default: true,
        })
        .select("id")
        .single();
      if (insErr || !created) {
        return NextResponse.json(
          { error: insErr?.message ?? "Failed to provision default calendar" },
          { status: 500 }
        );
      }
      calendarId = created.id;
    }
  }

  const { data, error } = await supabase
    .from("user_calendar_events")
    .insert({
      user_id: user.id,
      calendar_id: calendarId,
      title,
      description: typeof body.description === "string" ? body.description : null,
      location: typeof body.location === "string" ? body.location : null,
      start_at: body.start_at,
      end_at: body.end_at ?? null,
      all_day: !!body.all_day,
    })
    .select("id, calendar_id, title, description, location, start_at, end_at, all_day")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
