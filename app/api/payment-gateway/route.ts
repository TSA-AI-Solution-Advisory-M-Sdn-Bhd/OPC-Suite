import { NextRequest, NextResponse } from "next/server";
import { getAllGateways, getGatewaysForCountry } from "@/modules/payment-gateway/adapters";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(req: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const countryCode = req.nextUrl.searchParams.get("country");

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("payment_gateway_id, payment_gateway_credentials, country_code")
    .eq("id", user.id)
    .single();

  const userCountry = countryCode || profile?.country_code || "MY";
  const recommended = getGatewaysForCountry(userCountry);
  const all = getAllGateways();

  return NextResponse.json({
    current_gateway: profile?.payment_gateway_id || null,
    has_credentials: !!(profile?.payment_gateway_credentials && Object.keys(profile.payment_gateway_credentials).length > 0),
    country_code: userCountry,
    recommended_gateways: recommended,
    all_gateways: all,
  });
}

export async function POST(req: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { gateway_id, credentials } = await req.json();

  if (!gateway_id) {
    return NextResponse.json({ error: "gateway_id is required" }, { status: 400 });
  }

  const { error } = await supabase.from("user_profiles").upsert({
    id: user.id,
    payment_gateway_id: gateway_id,
    payment_gateway_credentials: credentials || {},
  }, { onConflict: "id" });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ success: true });
}
