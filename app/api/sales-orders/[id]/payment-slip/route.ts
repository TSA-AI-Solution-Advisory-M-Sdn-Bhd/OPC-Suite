import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

// GET — fetch current payment slip info
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(req, "sales.read");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data } = await supabase
    .from("sales_orders")
    .select("payment_slip_url, payment_slip_path, paid_at")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  return NextResponse.json(data ?? {});
}

// POST — generate a signed upload URL for the payment slip
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(request, "sales.write");
  if (guard) return guard;
  const { id: soId } = await params;
  const { user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { filename, contentType } = body;
  if (!filename) return NextResponse.json({ error: "filename required" }, { status: 400 });

  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storagePath = `${user.id}/payment-slips/${soId}/${Date.now()}_${safeName}`;

  const admin = getAdminClient();
  let result = await admin.storage.from("payment-slips").createSignedUploadUrl(storagePath);

  if (result.error) {
    await admin.storage.createBucket("payment-slips", { public: false });
    result = await admin.storage.from("payment-slips").createSignedUploadUrl(storagePath);
    if (result.error) return NextResponse.json({ error: result.error.message }, { status: 500 });
  }

  const { data: publicData } = admin.storage.from("payment-slips").getPublicUrl(storagePath);

  return NextResponse.json({
    signedUrl: result.data.signedUrl,
    path: storagePath,
    publicUrl: publicData.publicUrl,
  });
}
