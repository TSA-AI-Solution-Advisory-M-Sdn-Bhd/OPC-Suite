import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(req, "products.read");
  if (guard) return guard;
  const { id: productId } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("product_brochures")
    .select("*")
    .eq("product_id", productId)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(request, "products.write");
  if (guard) return guard;
  const { id: productId } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { name, storage_path, file_url, file_type, size_bytes } = body;

  if (!name || !storage_path) {
    return NextResponse.json({ error: "name and storage_path required" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("product_brochures")
    .insert({
      user_id: user.id,
      product_id: productId,
      name,
      storage_path,
      file_url: file_url ?? null,
      file_type: file_type ?? "application/pdf",
      size_bytes: size_bytes ?? 0,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
