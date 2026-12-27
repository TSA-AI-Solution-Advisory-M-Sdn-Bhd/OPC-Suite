import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(request, "products.write");
  if (guard) return guard;
  const { id: productId } = await params;
  const { user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { filename, contentType } = body;
  if (!filename) return NextResponse.json({ error: "filename required" }, { status: 400 });

  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storagePath = `${user.id}/${productId}/${Date.now()}_${safeName}`;

  const admin = getAdminClient();
  const { data, error } = await admin.storage
    .from("product-brochures")
    .createSignedUploadUrl(storagePath);

  if (error) {
    // Bucket might not exist — create and retry
    await admin.storage.createBucket("product-brochures", { public: false });
    const retry = await admin.storage.from("product-brochures").createSignedUploadUrl(storagePath);
    if (retry.error) return NextResponse.json({ error: retry.error.message }, { status: 500 });
    return NextResponse.json({ signedUrl: retry.data.signedUrl, path: storagePath, token: retry.data.token });
  }

  // Generate a public URL after upload (will work once object exists)
  const { data: publicData } = admin.storage.from("product-brochures").getPublicUrl(storagePath);

  return NextResponse.json({
    signedUrl: data.signedUrl,
    path: storagePath,
    token: data.token,
    publicUrl: publicData.publicUrl,
  });
}
