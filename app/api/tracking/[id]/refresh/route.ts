import { NextRequest, NextResponse } from "next/server";
import { fetchTrackingInfo } from "@/lib/tracking/providers";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  // Get the tracking record
  const { data: tracking, error: fetchError } = await supabase
    .from("shipment_trackings")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (fetchError || !tracking) {
    return NextResponse.json({ error: "Tracking record not found" }, { status: 404 });
  }

  // Get the user's tracking API credentials
  const { data: integration } = await supabase
    .from("user_integrations")
    .select("credentials")
    .eq("user_id", user.id)
    .eq("provider", "tracking_api")
    .eq("is_active", true)
    .maybeSingle();

  if (!integration?.credentials) {
    return NextResponse.json(
      { error: "No tracking API configured. Please set up a courier tracking API in Settings → Shipping & Tracking." },
      { status: 422 }
    );
  }

  try {
    const result = await fetchTrackingInfo(
      integration.credentials as unknown as Parameters<typeof fetchTrackingInfo>[0],
      tracking.tracking_number,
      tracking.carrier_code ?? tracking.carrier
    );

    const { data: updated, error: updateError } = await supabase
      .from("shipment_trackings")
      .update({
        current_status: result.current_status,
        estimated_delivery: result.estimated_delivery,
        tracking_events: JSON.parse(JSON.stringify(result.events)),
        tracking_url: result.tracking_url ?? tracking.tracking_url,
        last_checked_at: new Date().toISOString(),
        raw_response: null,
        updated_at: new Date().toISOString(),
      } as never)
      .eq("id", id)
      .eq("user_id", user.id)
      .select()
      .single();

    if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });
    return NextResponse.json(updated);
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to fetch tracking info" },
      { status: 500 }
    );
  }
}
