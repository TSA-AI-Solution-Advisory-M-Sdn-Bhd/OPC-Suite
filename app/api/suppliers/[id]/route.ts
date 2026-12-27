import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const raw = await request.json();
  const ALLOWED = [
    "name", "code", "email", "phone", "contact_person", "address", "city", "state", "country",
    "postal_code", "website", "payment_terms", "notes", "tax_id", "bank_details", "is_active",
    // International supplier fields (added in migration 053)
    "country_code", "address_line_1", "address_line_2", "state_region",
    "tax_id_country", "preferred_language", "currency",
  ];
  const body: Record<string, unknown> = {};
  for (const k of ALLOWED) { if (k in raw) body[k] = raw[k]; }

  const { data, error } = await supabase
    .from("suppliers")
    .update(body)
    .eq("id", id)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { error } = await supabase
    .from("suppliers")
    .update({ is_active: false })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return new NextResponse(null, { status: 204 });
}
