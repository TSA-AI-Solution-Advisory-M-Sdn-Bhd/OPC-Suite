import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";
import { checkPaymentLink } from "@/lib/accounting/payments";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(request, "accounting.write");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const raw = await request.json();
  const ALLOWED = ["direction", "amount", "currency", "method", "reference", "notes", "paid_at", "source_type", "source_id"];
  const payload: Record<string, unknown> = {};
  for (const k of ALLOWED) {
    if (k in raw) payload[k] = raw[k];
  }

  if ("source_type" in payload || "source_id" in payload || "currency" in payload) {
    const { data: existing } = await supabase
      .from("payment_records")
      .select("source_type, source_id, currency")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!existing) return NextResponse.json({ error: "Payment not found" }, { status: 404 });

    const next = { ...existing, ...payload };
    if (
      next.source_type !== existing.source_type &&
      !["manual", "sales_order", "purchase_order"].includes(String(next.source_type))
    ) {
      return NextResponse.json(
        { error: "source_type must be manual, sales_order or purchase_order" },
        { status: 400 }
      );
    }
    if (next.source_type === "manual") payload.source_id = null;
    const link = await checkPaymentLink(supabase, user.id, next);
    if (!link.ok) return NextResponse.json({ error: link.error }, { status: link.status });
  }

  const { data, error } = await supabase
    .from("payment_records")
    .update(payload)
    .eq("id", id)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(req, "accounting.write");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { error } = await supabase
    .from("payment_records")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return new NextResponse(null, { status: 204 });
}
