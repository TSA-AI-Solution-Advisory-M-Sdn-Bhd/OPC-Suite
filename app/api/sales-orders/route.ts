import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getFxSnapshot } from "@/lib/fx/snapshot";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(request: NextRequest) {
  const guard = await requireScope(request, "sales.read");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q");
  const status = searchParams.get("status");

  let query = supabase
    .from("sales_orders")
    .select("*, contacts(name, email, phone)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (q) {
    query = query.ilike("so_number", `%${q}%`);
  }
  if (status) {
    query = query.eq("status", status);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

/**
 * Columns a client may set on a sales order. Anything else (a stray `tax`
 * total, a typo'd field) is rejected with a readable message instead of being
 * spread into the insert, where PostgREST answers with a raw
 * "Could not find the 'x' column" error.
 *
 * Money columns are deliberately excluded: `subtotal`/`total` are derived from
 * the line items by `recalcSOTotals`, so accepting them here would let the
 * header drift away from the lines.
 */
const SO_WRITABLE_FIELDS = new Set([
  "contact_id", "deal_id", "so_number", "status", "order_date", "delivery_date",
  "currency", "discount", "freight_charges", "shipping_address", "billing_address",
  "notes", "payment_terms", "priority", "reference_number", "customer_po_number",
  "salesperson", "carrier", "tracking_number", "order_source", "stage_id",
  "dining_mode", "table_code", "guest_count", "automation_flags",
]);

function generateSoNumber(): string {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const rand = Math.floor(Math.random() * 9000 + 1000);
  return `SO-${date}-${rand}`;
}

export async function POST(request: NextRequest) {
  const guard = await requireScope(request, "sales.write");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { items, ...rest } = body;

  const unknown = Object.keys(rest).filter((k) => !SO_WRITABLE_FIELDS.has(k));
  if (unknown.length > 0) {
    return NextResponse.json(
      {
        error: `Unknown or read-only fields: ${unknown.join(", ")}. Totals are derived from the line items.`,
      },
      { status: 400 }
    );
  }

  const soData: Record<string, unknown> = {};
  for (const key of Object.keys(rest)) {
    if (rest[key] !== undefined) soData[key] = rest[key];
  }

  // `so_number` is NOT NULL. The dashboard generates one before submitting;
  // API/MCP callers rarely do, and used to hit a not-null violation.
  if (!soData.so_number) soData.so_number = generateSoNumber();

  const fx = await getFxSnapshot(user.id, soData.currency as string | undefined, null);

  const soRow = {
    ...soData,
    so_number: soData.so_number as string,
    user_id: user.id,
    ...fx,
  };

  const { data: so, error: soError } = await supabase
    .from("sales_orders")
    .insert(soRow)
    .select()
    .single();

  if (soError) return NextResponse.json({ error: soError.message }, { status: 500 });

  if (Array.isArray(items) && items.length > 0) {
    const rows = items.map((item: Record<string, unknown>) => ({
      sales_order_id: so.id,
      user_id: user.id,
      description: String(item.description ?? ""),
      qty: Number(item.qty ?? item.quantity ?? 1),
      unit_price: Number(item.unit_price ?? 0),
      discount_pct: Number(item.discount_pct ?? 0),
      product_id: (item.product_id as string | undefined) ?? null,
      item_id: (item.item_id as string | undefined) ?? null,
    }));

    const { error: itemsError } = await supabase.from("sales_order_items").insert(rows);
    if (itemsError) return NextResponse.json({ error: itemsError.message }, { status: 500 });

    // `total` on sales_order_items is a generated column, so read the rows back
    // rather than recomputing the arithmetic here.
    const { data: saved } = await supabase
      .from("sales_order_items")
      .select("total")
      .eq("sales_order_id", so.id)
      .eq("user_id", user.id);

    const subtotal = (saved ?? []).reduce(
      (sum: number, row: { total: number | null }) => sum + Number(row.total ?? 0),
      0
    );

    const { data: withTotals } = await supabase
      .from("sales_orders")
      .update({ subtotal, total: subtotal, updated_at: new Date().toISOString() })
      .eq("id", so.id)
      .eq("user_id", user.id)
      .select()
      .single();

    return NextResponse.json(withTotals ?? so, { status: 201 });
  }

  return NextResponse.json(so, { status: 201 });
}
