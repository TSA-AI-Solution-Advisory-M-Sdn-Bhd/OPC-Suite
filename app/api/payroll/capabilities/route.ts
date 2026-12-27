import { NextResponse } from "next/server";
import { getPayrollAdapter, getAllPayrollCapabilities } from "@/modules/payroll/adapters";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET() {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("country_code")
    .eq("id", user.id)
    .single();

  const countryCode = profile?.country_code || "MY";
  const adapter = getPayrollAdapter(countryCode);

  return NextResponse.json({
    country_code: countryCode,
    capabilities: adapter.capabilities,
    all_supported: getAllPayrollCapabilities(),
  });
}
