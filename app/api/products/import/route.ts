import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function POST(req: NextRequest) {
  const guard = await requireScope(req, "products.write");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await req.json();
  const rows = (body.rows ?? []) as Record<string, string>[];
  if (!rows.length) return NextResponse.json({ error: "No rows" }, { status: 400 });

  const records = rows.map((r) => ({
    user_id: user.id,
    name: r.name ?? r.Name ?? "",
    sku: r.sku ?? r.SKU ?? null,
    category: r.category ?? r.Category ?? null,
    price: (r.price ?? r.Price) != null ? Number(r.price ?? r.Price) : null,
    description: r.description ?? r.Description ?? null,
    is_active: true,
  })).filter((r) => r.name);

  const { data, error } = await supabase.from("products").insert(records).select("id");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ count: data?.length ?? 0 });
}
