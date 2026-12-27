import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { resolveStage } from "@/lib/crm/pipelineStages";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(req, "sales.read");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("sales_orders")
    .select("*, contacts(name, email, phone), sales_order_items(*, products(name, sku))")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error || !data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(data);
}

/**
 * Columns a client may edit directly. Money columns are derived from the line
 * items, and `status` is owned by the transition endpoint.
 */
const SO_PATCH_FIELDS = new Set([
  "contact_id", "deal_id", "so_number", "order_date", "delivery_date", "currency",
  "discount", "freight_charges", "shipping_address", "billing_address", "notes",
  "payment_terms", "priority", "reference_number", "customer_po_number",
  "salesperson", "carrier", "tracking_number", "stage_id",
  "dining_mode", "table_code", "guest_count",
]);

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(request, "sales.write");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { items, ...soData } = body;
  void items;

  // `status` is deliberately not writable here. Moving a sales order between
  // states runs a state machine plus side effects — stock reservation and
  // deduction, payment records, tax documents, the auto-send email — all of
  // which live in POST /api/sales-orders/{id}/transition. Setting the column
  // directly would skip every one of them and leave stock out of step with
  // the order.
  if ("status" in soData) {
    return NextResponse.json(
      {
        error:
          "status cannot be set directly — POST to /api/sales-orders/{id}/transition with { to_status } so stock, accounting and notifications stay in step.",
      },
      { status: 400 }
    );
  }

  // Accept a stage *name* from the workspace's own sales pipeline, so callers
  // can use whatever vocabulary the business configured rather than the
  // built-in status enum.
  if (typeof soData.stage === "string") {
    const resolved = await resolveStage(supabase, user.id, soData.stage_id, soData.stage, "sales_order", {
      fallbackToFirst: false,
    });
    if (resolved.error) return NextResponse.json({ error: resolved.error }, { status: 400 });
    if (resolved.stageId) soData.stage_id = resolved.stageId;
    delete soData.stage;
  }

  const unknown = Object.keys(soData).filter((k) => !SO_PATCH_FIELDS.has(k));
  if (unknown.length > 0) {
    return NextResponse.json(
      { error: `Unknown or read-only fields: ${unknown.join(", ")}. Totals are derived from the line items.` },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("sales_orders")
    .update({ ...soData, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(req, "sales.write");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { error } = await supabase
    .from("sales_orders")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return new NextResponse(null, { status: 204 });
}
