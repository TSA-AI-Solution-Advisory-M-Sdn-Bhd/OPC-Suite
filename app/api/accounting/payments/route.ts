import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";
import { checkPaymentLink } from "@/lib/accounting/payments";

export async function GET(req: NextRequest) {
  const guard = await requireScope(req, "accounting.read");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("payment_records")
    .select("*")
    .eq("user_id", user.id)
    .order("paid_at", { ascending: false })
    .limit(50);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const guard = await requireScope(request, "accounting.write");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 }); }

  // "claim" and "recurring_expense" payments are written by those modules.
  const sourceType = body.source_type ?? "manual";
  if (!["manual", "sales_order", "purchase_order"].includes(String(sourceType))) {
    return NextResponse.json(
      { error: "source_type must be manual, sales_order or purchase_order" },
      { status: 400 }
    );
  }
  const sourceId = sourceType === "manual" ? null : body.source_id || null;

  const link = await checkPaymentLink(supabase, user.id, {
    source_type: sourceType, source_id: sourceId, currency: body.currency,
  });
  if (!link.ok) return NextResponse.json({ error: link.error }, { status: link.status });

  let currency = body.currency || link.order?.currency;
  if (!currency) {
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("default_currency")
      .eq("id", user.id)
      .maybeSingle();
    currency = profile?.default_currency || "USD";
  }

  const { data, error } = await supabase
    .from("payment_records")
    .insert({
      ...(link.order ?? {}),
      ...body,
      source_type: sourceType,
      source_id: sourceId,
      currency,
      user_id: user.id,
    } as never)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
