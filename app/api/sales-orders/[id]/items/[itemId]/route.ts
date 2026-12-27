import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; itemId: string }> }
) {
  const guard = await requireScope(request, "sales.write");
  if (guard) return guard;
  const { id, itemId } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { description, qty, unit_price, discount_pct } = body;

  const { data, error } = await supabase
    .from("sales_order_items")
    .update({
      ...(description !== undefined && { description }),
      ...(qty !== undefined && { qty: Number(qty) }),
      ...(unit_price !== undefined && { unit_price: Number(unit_price) }),
      ...(discount_pct !== undefined && { discount_pct: Number(discount_pct) }),
    })
    .eq("id", itemId)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await recalcSOTotals(supabase, id, user.id);
  return NextResponse.json(data);
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; itemId: string }> }
) {
  const guard = await requireScope(req, "sales.write");
  if (guard) return guard;
  const { id, itemId } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { error } = await supabase
    .from("sales_order_items")
    .delete()
    .eq("id", itemId)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await recalcSOTotals(supabase, id, user.id);
  return new NextResponse(null, { status: 204 });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function recalcSOTotals(supabase: any, soId: string, userId: string) {
  const { data: items } = await supabase
    .from("sales_order_items")
    .select("total")
    .eq("sales_order_id", soId)
    .eq("user_id", userId);

  const subtotal = (items ?? []).reduce((s: number, i: { total: number }) => s + Number(i.total), 0);
  await supabase
    .from("sales_orders")
    .update({ subtotal, total: subtotal, updated_at: new Date().toISOString() })
    .eq("id", soId)
    .eq("user_id", userId);
}
