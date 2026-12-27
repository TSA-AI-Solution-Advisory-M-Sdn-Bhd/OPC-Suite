import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(req: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const url = req.nextUrl;
  const status = url.searchParams.get("status");
  const priority = url.searchParams.get("priority");
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const q = url.searchParams.get("q");

  const projectId = url.searchParams.get("project_id");

  let query = supabase
    .from("service_jobs")
    .select("*, contacts(id, name, company, phone), sales_orders(id, so_number), projects(id, project_number, title), service_assignments(id, employee_id, role, status, employees(id, name))")
    .eq("user_id", user.id)
    .order("scheduled_date", { ascending: true, nullsFirst: false });

  if (status) {
    const statuses = status.split(",").map(s => s.trim());
    query = statuses.length > 1 ? query.in("status", statuses) : query.eq("status", status);
  }
  if (priority) query = query.eq("priority", priority);
  if (from) query = query.gte("scheduled_date", from);
  if (to) query = query.lte("scheduled_date", to);
  if (q) query = query.ilike("title", `%${q}%`);
  if (projectId) query = query.eq("project_id", projectId);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ jobs: data ?? [] });
}

export async function POST(req: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await req.json();
  const {
    title, description, service_type, priority, status,
    sales_order_id, contact_id, project_id,
    scheduled_date, scheduled_start, scheduled_end,
    service_address, notes,
  } = body;

  if (!title?.trim()) {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }

  const payload: Record<string, unknown> = {
    user_id: user.id,
    title: title.trim(),
    description: description || null,
    service_type: service_type || "other",
    priority: priority || "normal",
    status: status || "draft",
    sales_order_id: sales_order_id || null,
    contact_id: contact_id || null,
    project_id: project_id || null,
    scheduled_date: scheduled_date || null,
    scheduled_start: scheduled_start || null,
    scheduled_end: scheduled_end || null,
    service_address: service_address || null,
    notes: notes || null,
  };

  const { data, error } = await supabase
    .from("service_jobs").insert(payload as never).select("*").single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ job: data }, { status: 201 });
}
