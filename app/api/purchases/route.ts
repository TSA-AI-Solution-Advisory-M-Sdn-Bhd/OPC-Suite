import { NextRequest, NextResponse } from "next/server";
import { getFxSnapshot } from "@/lib/fx/snapshot";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q");
  const status = searchParams.get("status");
  const supplierId = searchParams.get("supplier_id");
  const projectId = searchParams.get("project_id");
  const serviceJobId = searchParams.get("service_job_id");

  let query = supabase
    .from("purchase_orders")
    .select("*, suppliers(name, code), projects(id, project_number, title), service_jobs(id, title)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (q) query = query.ilike("po_number", `%${q}%`);
  if (status) query = query.eq("status", status);
  // Was accepted on the wire but never applied.
  if (supplierId) query = query.eq("supplier_id", supplierId);
  if (projectId) query = query.eq("project_id", projectId);
  if (serviceJobId) query = query.eq("service_job_id", serviceJobId);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

function generatePoNumber(): string {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const rand = Math.floor(Math.random() * 9000 + 1000);
  return `PO-${date}-${rand}`;
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { items, ...poData } = body;

  // `po_number` is NOT NULL. The dashboard generates one before submitting;
  // API/MCP callers rarely do.
  if (!poData.po_number) poData.po_number = generatePoNumber();

  // A PO is denominated in whatever the supplier invoices in. Falling back to
  // the purchase_orders column default (USD) silently mispriced every PO raised
  // against a non-USD supplier.
  if (!poData.currency && poData.supplier_id) {
    const { data: supplier } = await supabase
      .from("suppliers")
      .select("currency")
      .eq("id", poData.supplier_id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (supplier?.currency) poData.currency = supplier.currency;
  }

  const fx = await getFxSnapshot(
    user.id,
    poData.currency,
    typeof poData.total === "number" ? poData.total : null
  );

  const { data: po, error: poError } = await supabase
    .from("purchase_orders")
    .insert({ ...poData, user_id: user.id, ...fx })
    .select()
    .single();

  if (poError) return NextResponse.json({ error: poError.message }, { status: 500 });

  if (items && items.length > 0) {
    const { error: itemsError } = await supabase.from("purchase_order_items").insert(
      items.map((item: Record<string, unknown>) => ({ ...item, purchase_order_id: po.id, user_id: user.id }))
    );
    if (itemsError) return NextResponse.json({ error: itemsError.message }, { status: 500 });
  }

  return NextResponse.json(po, { status: 201 });
}
