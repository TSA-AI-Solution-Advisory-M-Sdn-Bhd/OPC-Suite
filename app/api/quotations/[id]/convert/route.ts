import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getFxSnapshot } from "@/lib/fx/snapshot";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

function generateOrderNumber(): string {
  const now = new Date();
  const date = now.toISOString().slice(0, 10).replace(/-/g, "");
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `SO-${date}-${rand}`;
}

export async function POST(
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
    .select("*, quotation_items(*)")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (fetchErr || !quotation) {
    return NextResponse.json({ error: "Quotation not found" }, { status: 404 });
  }

  if (quotation.status === "converted") {
    return NextResponse.json(
      { error: "Quotation has already been converted" },
      { status: 422 }
    );
  }

  if (!["accepted", "sent", "viewed"].includes(quotation.status)) {
    return NextResponse.json(
      { error: `Cannot convert a quotation with status '${quotation.status}'` },
      { status: 422 }
    );
  }

  // Re-snapshot FX at conversion time. The quotation was priced N days ago
  // — if rates moved, the SO's reporting basis should match today's books,
  // not the quote's. (If you want the quote's locked rate instead, just
  // copy quotation.fx_rate_to_base + quotation.base_currency over.)
  const fx = await getFxSnapshot(user.id, quotation.currency, quotation.total);

  const { data: salesOrder, error: soError } = await supabase
    .from("sales_orders")
    .insert({
      user_id: user.id,
      so_number: generateOrderNumber(),
      status: "draft",
      contact_id: quotation.contact_id,
      currency: quotation.currency,
      subtotal: quotation.subtotal,
      tax: quotation.tax_amount ?? 0,
      discount: quotation.discount_value ?? 0,
      total: quotation.total,
      notes: quotation.title,
      ...fx,
    })
    .select()
    .single();

  if (soError) return NextResponse.json({ error: soError.message }, { status: 500 });

  const qItems = quotation.quotation_items ?? [];
  if (qItems.length > 0) {
    const soItems = qItems.map(
      (item: {
        product_id: string | null;
        description: string;
        quantity: number;
        unit_price: number;
        discount: number | null;
        tax_rate: number | null;
        subtotal: number;
      }) => ({
        sales_order_id: salesOrder.id,
        user_id: user.id,
        product_id: item.product_id,
        description: item.description,
        qty: item.quantity,
        unit_price: item.unit_price,
        discount_pct: item.discount ?? 0,
        total: item.subtotal,
      })
    );

    const { error: itemsErr } = await supabase
      .from("sales_order_items")
      .insert(soItems);

    if (itemsErr) return NextResponse.json({ error: itemsErr.message }, { status: 500 });
  }

  const { error: updateErr } = await supabase
    .from("quotations")
    .update({
      status: "converted",
      converted_to_so_id: salesOrder.id,
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (updateErr) return NextResponse.json({ error: updateErr.message }, { status: 500 });

  // Auto-create a service job when:
  //   - the user has opted into automation_settings.auto_create_service_job, AND
  //   - the quotation was authored from a service-style template.
  // The job stays in `draft` so dispatchers can schedule/assign before it goes live.
  let serviceJobId: string | null = null;
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("automation_settings")
    .eq("id", user.id)
    .maybeSingle();
  const autoCreate =
    (profile?.automation_settings as Record<string, unknown> | null | undefined)
      ?.auto_create_service_job === true;
  const isService =
    quotation.template === "service" ||
    quotation.template === "service_job" ||
    !!quotation.service_job_id;

  if (autoCreate && isService && !quotation.service_job_id) {
    const { data: job } = await supabase
      .from("service_jobs")
      .insert({
        user_id: user.id,
        title: quotation.title || `Service for ${quotation.quotation_number}`,
        description: quotation.notes ?? null,
        service_type: "other",
        priority: "normal",
        status: "draft",
        sales_order_id: salesOrder.id,
        contact_id: quotation.contact_id ?? null,
        project_id: quotation.project_id ?? null,
        notes: `Auto-created from quotation ${quotation.quotation_number}`,
      })
      .select("id")
      .single();
    serviceJobId = job?.id ?? null;
    if (serviceJobId) {
      await supabase.from("quotations").update({ service_job_id: serviceJobId }).eq("id", id);
    }
  }

  return NextResponse.json({
    quotation_id: id,
    sales_order_id: salesOrder.id,
    so_number: salesOrder.so_number,
    service_job_id: serviceJobId,
  }, { status: 201 });
}
