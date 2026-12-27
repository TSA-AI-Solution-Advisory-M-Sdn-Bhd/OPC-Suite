import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q");
  const status = searchParams.get("status");
  const source = searchParams.get("source");
  const page = parseInt(searchParams.get("page") || "1");
  const limit = parseInt(searchParams.get("limit") || "50");
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  let query = supabase
    .from("leads")
    .select("*, contacts(name, email, company)", { count: "exact" })
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (q) {
    const sq = q.replace(/[%_,().]/g, "");
    query = query.or(`first_name.ilike.%${sq}%,last_name.ilike.%${sq}%,email.ilike.%${sq}%,company.ilike.%${sq}%`);
  }
  if (status) query = query.eq("status", status);
  if (source) query = query.eq("source", source);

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
    "first_name", "last_name", "contact_id", "email", "phone", "company",
    "source", "status", "score", "notes", "tags", "assigned_to",
  ];
  const leadData: Record<string, unknown> = {};
  for (const key of ALLOWED_FIELDS) {
    if (key in body) leadData[key] = body[key];
  }

  if (!leadData.first_name) {
    return NextResponse.json({ error: "first_name is required" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("leads")
    .insert({ ...leadData, user_id: user.id } as never)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
