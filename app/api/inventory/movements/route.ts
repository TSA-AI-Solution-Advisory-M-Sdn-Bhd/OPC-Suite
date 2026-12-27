import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(request: NextRequest) {
  const guard = await requireScope(request, "inventory.read");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const itemId = searchParams.get("item_id");
  const projectId = searchParams.get("project_id");
  const serviceJobId = searchParams.get("service_job_id");
  const limit = Number(searchParams.get("limit") ?? 100);

  let query = supabase
    .from("inventory_movements")
    .select("*, inventory_items(name, sku, uom), projects(id, project_number, title), service_jobs(id, title)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (itemId) query = query.eq("item_id", itemId);
  if (projectId) query = query.eq("project_id", projectId);
  if (serviceJobId) query = query.eq("service_job_id", serviceJobId);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}
