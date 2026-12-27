import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const q = searchParams.get("q");

  let query = supabase
    .from("projects")
    .select("*, contacts(name, company), sales_orders(so_number)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (status && status !== "all") {
    const statuses = status.split(",").map(s => s.trim());
    query = statuses.length > 1 ? query.in("status", statuses) : query.eq("status", statuses[0]);
  }
  if (q) query = query.or(`title.ilike.%${q}%,project_number.ilike.%${q}%`);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { title, description, sales_order_id, contact_id, priority, start_date, target_end_date, budget_estimated, currency, tags } = body;

  if (!title) return NextResponse.json({ error: "title required" }, { status: 400 });

  // Generate project number PRJ-YYYY-NNN
  const year = new Date().getFullYear();
  const { count } = await supabase
    .from("projects")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .ilike("project_number", `PRJ-${year}-%`);

  const seq = String((count ?? 0) + 1).padStart(3, "0");
  const project_number = `PRJ-${year}-${seq}`;

  const { data, error } = await supabase
    .from("projects")
    .insert({
      user_id: user.id,
      title,
      description: description || null,
      project_number,
      sales_order_id: sales_order_id || null,
      contact_id: contact_id || null,
      priority: priority || "medium",
      start_date: start_date || null,
      target_end_date: target_end_date || null,
      budget_estimated: budget_estimated || 0,
      currency: currency || "MYR",
      tags: tags || [],
    })
    .select("*, contacts(name, company), sales_orders(so_number)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
