import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function POST(req: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await req.json();
  const rows = (body.rows ?? []) as Record<string, string>[];
  if (!rows.length) return NextResponse.json({ error: "No rows" }, { status: 400 });

  const records = rows.map((r) => ({
    user_id: user.id,
    name: r.name ?? r.Name ?? "",
    code: r.code ?? r.Code ?? null,
    email: r.email ?? r.Email ?? null,
    phone: r.phone ?? r.Phone ?? null,
    currency: r.currency ?? r.Currency ?? "USD",
    payment_terms: r.payment_terms ?? r["Payment Terms"] ?? null,
    country: r.country ?? r.Country ?? null,
    category: r.category ?? r.Category ?? null,
    website: r.website ?? r.Website ?? null,
    is_active: true,
  })).filter((r) => r.name);

  const { data, error } = await supabase.from("suppliers").insert(records).select("id");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ count: data?.length ?? 0 });
}
