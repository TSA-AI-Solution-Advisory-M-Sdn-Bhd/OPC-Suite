import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireScope(req, "quotations.read");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("quotations")
    .select("*, quotation_items(*)")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 404 });
  return NextResponse.json(data);
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireScope(req, "quotations.write");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await req.json();
  const { items, ...quotationData } = body;

  if (Object.keys(quotationData).length > 0) {
    const { error } = await supabase
      .from("quotations")
      .update(quotationData)
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (items) {
    const { error: delError } = await supabase
      .from("quotation_items")
      .delete()
      .eq("quotation_id", id);

    if (delError) return NextResponse.json({ error: delError.message }, { status: 500 });

    if (items.length > 0) {
      const processedItems = items.map(
        (item: { quantity: number; unit_price: number; discount?: number; sort_order?: number }, idx: number) => ({
          ...item,
          quotation_id: id,
          subtotal: item.quantity * item.unit_price - (item.discount ?? 0),
          sort_order: item.sort_order ?? idx,
        })
      );

      const { error: insError } = await supabase
        .from("quotation_items")
        .insert(processedItems);

      if (insError) return NextResponse.json({ error: insError.message }, { status: 500 });

      const subtotal = processedItems.reduce(
        (sum: number, item: { subtotal: number }) => sum + item.subtotal,
        0
      );

      const discountAmount =
        (quotationData.discount_type ?? "fixed") === "percentage"
          ? subtotal * ((quotationData.discount_value ?? 0) / 100)
          : (quotationData.discount_value ?? 0);

      const taxableAmount = subtotal - discountAmount;
      const taxRate = quotationData.tax_rate ?? 0;
      const taxAmount = taxableAmount * (taxRate / 100);
      const total = taxableAmount + taxAmount;

      await supabase
        .from("quotations")
        .update({ subtotal, tax_amount: taxAmount, total })
        .eq("id", id)
        .eq("user_id", user.id);
    }
  }

  const { data: updated, error: fetchErr } = await supabase
    .from("quotations")
    .select("*, quotation_items(*)")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 });
  return NextResponse.json(updated);
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireScope(req, "quotations.write");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data: quotation, error: fetchErr } = await supabase
    .from("quotations")
    .select("status")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (fetchErr || !quotation) {
    return NextResponse.json({ error: "Quotation not found" }, { status: 404 });
  }

  if (quotation.status !== "draft") {
    return NextResponse.json(
      { error: "Only draft quotations can be deleted" },
      { status: 422 }
    );
  }

  await supabase.from("quotation_items").delete().eq("quotation_id", id);

  const { error } = await supabase
    .from("quotations")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
