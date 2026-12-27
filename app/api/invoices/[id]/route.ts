import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data, error } = await supabase
    .from("invoices")
    .select("*, invoice_items(*)")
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
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { items, ...invoiceData } = body;

  if (Object.keys(invoiceData).length > 0) {
    const { error } = await supabase
      .from("invoices")
      .update(invoiceData)
      .eq("id", id)
      .eq("user_id", user.id);

    if (error)
      return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (items) {
    const { error: delError } = await supabase
      .from("invoice_items")
      .delete()
      .eq("invoice_id", id);

    if (delError)
      return NextResponse.json({ error: delError.message }, { status: 500 });

    if (items.length > 0) {
      const processedItems = items.map(
        (
          item: {
            quantity: number;
            unit_price: number;
            discount?: number;
            tax_rate?: number;
            sort_order?: number;
          },
          idx: number
        ) => ({
          ...item,
          invoice_id: id,
          subtotal: item.quantity * item.unit_price - (item.discount ?? 0),
          tax_rate: item.tax_rate ?? 0,
          sort_order: item.sort_order ?? idx,
        })
      );

      const { error: insError } = await supabase
        .from("invoice_items")
        .insert(processedItems);

      if (insError)
        return NextResponse.json({ error: insError.message }, { status: 500 });

      const subtotal = processedItems.reduce(
        (sum: number, item: { subtotal: number }) => sum + item.subtotal,
        0
      );

      const discountAmount =
        (invoiceData.discount_type ?? "fixed") === "percentage"
          ? subtotal * ((invoiceData.discount_value ?? 0) / 100)
          : (invoiceData.discount_value ?? 0);

      const taxableAmount = subtotal - discountAmount;
      const taxRate = invoiceData.tax_rate ?? 0;
      const taxAmount = taxableAmount * (taxRate / 100);
      const total = taxableAmount + taxAmount;

      await supabase
        .from("invoices")
        .update({ subtotal, tax_amount: taxAmount, total })
        .eq("id", id)
        .eq("user_id", user.id);
    }
  }

  const { data: updated, error: fetchErr } = await supabase
    .from("invoices")
    .select("*, invoice_items(*)")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (fetchErr)
    return NextResponse.json({ error: fetchErr.message }, { status: 500 });
  return NextResponse.json(updated);
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: invoice, error: fetchErr } = await supabase
    .from("invoices")
    .select("status")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (fetchErr || !invoice) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  if (invoice.status !== "draft") {
    return NextResponse.json(
      { error: "Only draft invoices can be deleted" },
      { status: 422 }
    );
  }

  await supabase.from("invoice_items").delete().eq("invoice_id", id);

  const { error } = await supabase
    .from("invoices")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
