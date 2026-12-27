import { NextRequest, NextResponse } from "next/server";
import { resolveDealStage } from "@/lib/crm/pipelineStages";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q");
  const status = searchParams.get("status");
  const stage_id = searchParams.get("stage_id");
  const page = parseInt(searchParams.get("page") || "1");
  const limit = parseInt(searchParams.get("limit") || "50");
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  let query = supabase
    .from("deals")
    .select("*, contacts(name, email, company)", { count: "exact" })
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (q) {
    const sq = q.replace(/[%_,().]/g, "");
    query = query.or(`title.ilike.%${sq}%,notes.ilike.%${sq}%`);
  }
  if (status) query = query.eq("status", status);
  if (stage_id) query = query.eq("stage_id", stage_id);

  query = query.range(from, to);

  const { data, error, count } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data, count, page, limit });
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();

  const ALLOWED_FIELDS = [
    "title", "contact_id", "stage_id", "pipeline_id", "value", "currency",
    "expected_close_date", "probability", "status", "notes", "description",
  ];
  const dealData: Record<string, unknown> = {};
  for (const key of ALLOWED_FIELDS) {
    if (key in body) dealData[key] = body[key];
  }

  if (!dealData.title) {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }

  const resolved = await resolveDealStage(supabase, user.id, dealData.stage_id, body.stage);
  if (resolved.error) {
    return NextResponse.json({ error: resolved.error }, { status: 400 });
  }
  dealData.stage_id = resolved.stageId;

  const { data, error } = await supabase
    .from("deals")
    .insert({ ...dealData, user_id: user.id } as never)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
