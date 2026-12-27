import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const category = searchParams.get("category");

  let query = supabase
    .from("fixed_assets")
    .select("*")
    .eq("user_id", user.id)
    .order("purchase_date", { ascending: false });

  if (status) query = query.eq("status", status);
  if (category) query = query.eq("category", category);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { name, purchase_date, purchase_price } = body;
  if (!name || !purchase_date || !purchase_price) {
    return NextResponse.json({ error: "name, purchase_date, purchase_price required" }, { status: 400 });
  }

  const { count } = await supabase
    .from("fixed_assets")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);

  const assetNumber = `FA-${String((count ?? 0) + 1).padStart(4, "0")}`;
  const price = Number(purchase_price);
  const residual = Number(body.residual_value ?? 0);

  const { data, error } = await supabase
    .from("fixed_assets")
    .insert({
      user_id: user.id,
      asset_number: assetNumber,
      name,
      description: body.description || null,
      category: body.category || "equipment",
      location: body.location || null,
      purchase_date,
      purchase_price: price,
      currency: body.currency || "MYR",
      supplier_id: body.supplier_id || null,
      useful_life_months: body.useful_life_months || 60,
      depreciation_method: body.depreciation_method || "straight_line",
      residual_value: residual,
      accumulated_depreciation: 0,
      net_book_value: price,
      notes: body.notes || null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
