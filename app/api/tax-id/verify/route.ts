/**
 * POST /api/tax-id/verify
 * Body: { country: "DE", tax_id: "DE123456789", scope?: "contact"|"supplier"|"self", scope_id?: uuid }
 *
 * Verifies the tax ID against the appropriate authority (VIES for EU,
 * syntax-only for others) and logs the result to `tax_id_verifications`.
 * Also writes the validated flag + timestamp back to the contact/supplier
 * row when `scope` + `scope_id` are provided.
 *
 * The audit log is required for EU compliance: if you treat a sale as
 * reverse-charge based on a VAT ID, you must keep evidence the ID was valid
 * at the time of supply.
 */
import { NextRequest, NextResponse } from "next/server";
import { verifyTaxId } from "@/lib/tax-id/verify";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function POST(req: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  let body: { country?: string; tax_id?: string; scope?: string; scope_id?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { country, tax_id, scope, scope_id } = body;
  if (!country || !tax_id) {
    return NextResponse.json(
      { error: "country and tax_id are required" },
      { status: 400 }
    );
  }

  const result = await verifyTaxId(country, tax_id);

  // 1. Audit log
  const { error: logError } = await supabase.from("tax_id_verifications").insert({
    user_id: user.id,
    scope: scope ?? "manual",
    scope_id: scope_id ?? null,
    country_code: result.country_code,
    tax_id: result.tax_id,
    is_valid: result.is_valid,
    name_match: result.name ?? null,
    address_match: result.address ?? null,
    raw_response: result.raw ? JSON.parse(JSON.stringify(result.raw)) : null,
    source: result.source,
  });
  if (logError) {
    return NextResponse.json(
      { error: "Could not log verification", detail: logError.message },
      { status: 500 }
    );
  }

  // 2. Update the owning record if applicable
  if (scope_id && (scope === "contact" || scope === "supplier")) {
    const patch = {
      tax_id: result.tax_id,
      tax_id_country: result.country_code,
      tax_id_valid: result.is_valid,
      tax_id_validated_at: new Date().toISOString(),
    };
    if (scope === "contact") {
      await supabase.from("contacts").update(patch).eq("id", scope_id).eq("user_id", user.id);
    } else {
      await supabase.from("suppliers").update(patch).eq("id", scope_id).eq("user_id", user.id);
    }
  }

  return NextResponse.json(result);
}
