import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; brochureId: string }> }
) {
  const guard = await requireScope(req, "products.write");
  if (guard) return guard;
  const { brochureId } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  // Get storage path before deleting record
  const { data: brochure } = await supabase
    .from("product_brochures")
    .select("storage_path")
    .eq("id", brochureId)
    .eq("user_id", user.id)
    .single();

  if (!brochure) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Remove from storage
  if (brochure.storage_path) {
    await supabase.storage.from("product-brochures").remove([brochure.storage_path]);
  }

  const { error } = await supabase
    .from("product_brochures")
    .delete()
    .eq("id", brochureId)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return new NextResponse(null, { status: 204 });
}
