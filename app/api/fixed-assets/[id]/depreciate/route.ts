import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data: asset } = await supabase
    .from("fixed_assets")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (!asset) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (asset.status !== "active") {
    return NextResponse.json({ error: "Asset is not active" }, { status: 400 });
  }

  const price = Number(asset.purchase_price);
  const residual = Number(asset.residual_value);
  const depreciable = price - residual;
  const months = Number(asset.useful_life_months);

  let monthlyDep = 0;
  if (asset.depreciation_method === "straight_line") {
    monthlyDep = depreciable / months;
  } else {
    const annualRate = 2 / (months / 12);
    const currentNBV = Number(asset.net_book_value);
    monthlyDep = Math.min(currentNBV * annualRate / 12, currentNBV - residual);
  }

  monthlyDep = Math.max(0, Math.round(monthlyDep * 100) / 100);

  const newAccDep = Number(asset.accumulated_depreciation) + monthlyDep;
  const newNBV = Math.max(residual, price - newAccDep);

  const { data, error } = await supabase
    .from("fixed_assets")
    .update({
      accumulated_depreciation: Math.round(newAccDep * 100) / 100,
      net_book_value: Math.round(newNBV * 100) / 100,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    asset: data,
    depreciation_amount: monthlyDep,
    message: `Depreciated ${asset.currency} ${monthlyDep.toFixed(2)} for ${asset.name}`,
  });
}
