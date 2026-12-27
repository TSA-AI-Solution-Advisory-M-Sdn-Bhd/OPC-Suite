import { NextRequest, NextResponse } from "next/server";
import { recalcPurchaseOrderTotals } from "@/lib/purchases/totals";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; itemId: string }> }
) {
  const { id, itemId } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { description, qty, unit_price } = body;

  const { data, error } = await supabase
    .from("purchase_order_items")
    .update({
      ...(description !== undefined && { description }),
      ...(qty !== undefined && { qty: Number(qty) }),
      ...(unit_price !== undefined && { unit_price: Number(unit_price) }),
    })
    .eq("id", itemId)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await recalcPurchaseOrderTotals(supabase, id, user.id);
  return NextResponse.json(data);
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; itemId: string }> }
) {
  const { id, itemId } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { error } = await supabase
    .from("purchase_order_items")
    .delete()
    .eq("id", itemId)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await recalcPurchaseOrderTotals(supabase, id, user.id);
  return new NextResponse(null, { status: 204 });
}

