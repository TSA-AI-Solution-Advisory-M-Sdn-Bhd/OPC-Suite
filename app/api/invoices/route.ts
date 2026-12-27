import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

function generateInvoiceNumber(): string {
  const now = new Date();
  const date = now.toISOString().slice(0, 10).replace(/-/g, "");
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `INV-${date}-${rand}`;
}

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const search = searchParams.get("search");
  const contactId = searchParams.get("contact_id");
  const dealId = searchParams.get("deal_id");

  let query = supabase
    .from("invoices")
    .select(
      "*, contacts(id, name, email, company), deals(id, title)",
      { count: "exact" }
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (status) query = query.eq("status", status);
  if (search) {
    query = query.or(
      `invoice_number.ilike.%${search}%,title.ilike.%${search}%,contact_name.ilike.%${search}%`
    );
  }
  if (contactId) query = query.eq("contact_id", contactId);
  if (dealId) query = query.eq("deal_id", dealId);

  const { data, count, error } = await query;
  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ data, count });
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const { items, ...invoiceData } = body;

  const processedItems = (items ?? []).map(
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
      subtotal: item.quantity * item.unit_price - (item.discount ?? 0),
      tax_rate: item.tax_rate ?? 0,
      sort_order: item.sort_order ?? idx,
    })
  );

  const subtotal = processedItems.reduce(
    (sum: number, item: { subtotal: number }) => sum + item.subtotal,
    0
  );

  const discountAmount =
    invoiceData.discount_type === "percentage"
      ? subtotal * ((invoiceData.discount_value ?? 0) / 100)
      : (invoiceData.discount_value ?? 0);

  const taxableAmount = subtotal - discountAmount;
  const taxRate = invoiceData.tax_rate ?? 0;
  const taxAmount = taxableAmount * (taxRate / 100);
  const total = taxableAmount + taxAmount;

  const { data: invoice, error: invError } = await supabase
    .from("invoices")
    .insert({
      ...invoiceData,
      user_id: user.id,
      invoice_number: generateInvoiceNumber(),
      status: "draft",
      subtotal,
      tax_amount: taxAmount,
      total,
    })
    .select()
    .single();

  if (invError)
    return NextResponse.json({ error: invError.message }, { status: 500 });

  if (processedItems.length > 0) {
    const { error: itemsError } = await supabase.from("invoice_items").insert(
      processedItems.map((item: Record<string, unknown>) => ({
        ...item,
        invoice_id: invoice.id,
      }))
    );
    if (itemsError)
      return NextResponse.json({ error: itemsError.message }, { status: 500 });
  }

  const { data: full } = await supabase
    .from("invoices")
    .select("*, invoice_items(*)")
    .eq("id", invoice.id)
    .single();

  return NextResponse.json(full, { status: 201 });
}
