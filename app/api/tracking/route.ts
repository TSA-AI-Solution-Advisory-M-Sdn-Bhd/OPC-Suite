import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";
import {
  fetchTrackingInfo,
  normalizeCarrierCode,
  getCarrierTrackingUrl,
} from "@/lib/tracking/providers";

export async function GET(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const sales_order_id = searchParams.get("sales_order_id");
  if (!sales_order_id) {
    return NextResponse.json({ error: "sales_order_id is required" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("shipment_trackings")
    .select("*")
    .eq("user_id", user.id)
    .eq("sales_order_id", sales_order_id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { sales_order_id, tracking_number, carrier } = body;

  if (!sales_order_id || !tracking_number || !carrier) {
    return NextResponse.json(
      { error: "sales_order_id, tracking_number, and carrier are required" },
      { status: 400 }
    );
  }

  const carrier_code = body.carrier_code ?? normalizeCarrierCode(carrier);
  const tracking_url = getCarrierTrackingUrl(carrier_code, tracking_number);

  // Insert the tracking record
  const { data: tracking, error: insertError } = await supabase
    .from("shipment_trackings")
    .insert({
      user_id: user.id,
      sales_order_id,
      tracking_number,
      carrier,
      carrier_code,
      tracking_url,
      current_status: "pending",
      tracking_events: [],
    })
    .select()
    .single();

  if (insertError) return NextResponse.json({ error: insertError.message }, { status: 500 });

  // Also update the sales_order's tracking_number and carrier columns (for backward compat)
  await supabase
    .from("sales_orders")
    .update({ tracking_number, carrier })
    .eq("id", sales_order_id)
    .eq("user_id", user.id);

  // Attempt an initial fetch from the tracking API (non-blocking — best effort)
  try {
    const { data: integrationRows } = await supabase
      .from("user_integrations")
      .select("credentials")
      .eq("user_id", user.id)
      .eq("provider", "tracking_api")
      .eq("is_active", true)
      .maybeSingle();

    if (integrationRows?.credentials) {
      const result = await fetchTrackingInfo(
        integrationRows.credentials as unknown as Parameters<typeof fetchTrackingInfo>[0],
        tracking_number,
        carrier_code
      );

      await supabase
        .from("shipment_trackings")
        .update({
          current_status: result.current_status,
          estimated_delivery: result.estimated_delivery,
          tracking_events: JSON.parse(JSON.stringify(result.events)),
          tracking_url: result.tracking_url ?? tracking_url,
          last_checked_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        } as never)
        .eq("id", tracking.id);

      return NextResponse.json({ ...tracking, ...result }, { status: 201 });
    }
  } catch {
    // Initial fetch failed — return the record without events
  }

  return NextResponse.json(tracking, { status: 201 });
}
