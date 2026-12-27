import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("project_cost_items")
    .select("*, suppliers(name), purchase_orders(po_number, status, total)")
    .eq("project_id", id)
    .eq("user_id", user.id)
    .order("sort_order", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { category, description, estimated_amount, actual_amount, supplier_id, purchase_order_id, notes, sort_order } = body;

  if (!description) return NextResponse.json({ error: "description required" }, { status: 400 });

  const { data, error } = await supabase
    .from("project_cost_items")
    .insert({
      user_id: user.id,
      project_id: id,
      category: category || "other",
      description,
      estimated_amount: estimated_amount ?? 0,
      actual_amount: actual_amount ?? 0,
      supplier_id: supplier_id || null,
      purchase_order_id: purchase_order_id || null,
      notes: notes || null,
      sort_order: sort_order ?? 0,
    })
    .select("*, suppliers(name), purchase_orders(po_number)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { cost_item_id, ...rest } = body;
  if (!cost_item_id) return NextResponse.json({ error: "cost_item_id required" }, { status: 400 });

  const allowed = ["category", "description", "estimated_amount", "actual_amount", "supplier_id", "purchase_order_id", "notes", "sort_order"];
  const updates: Record<string, unknown> = {};
  for (const k of allowed) {
    if (k in rest) updates[k] = rest[k];
  }

  const { data, error } = await supabase
    .from("project_cost_items")
    .update(updates)
    .eq("id", cost_item_id)
    .eq("project_id", id)
    .eq("user_id", user.id)
    .select("*, suppliers(name), purchase_orders(po_number)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const costItemId = searchParams.get("cost_item_id");
  if (!costItemId) return NextResponse.json({ error: "cost_item_id required" }, { status: 400 });

  const { error } = await supabase
    .from("project_cost_items")
    .delete()
    .eq("id", costItemId)
    .eq("project_id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
