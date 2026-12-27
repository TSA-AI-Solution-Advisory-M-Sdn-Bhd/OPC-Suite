import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function POST(req: NextRequest) {
  const guard = await requireScope(req, "contacts.write");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await req.json();
  const rows = (body.rows ?? []) as Record<string, string>[];
  if (!rows.length) return NextResponse.json({ error: "No rows" }, { status: 400 });

  const records = rows.map((r) => ({
    user_id: user.id,
    name: r.name ?? r.Name ?? "",
    email: r.email ?? r.Email ?? null,
    phone: r.phone ?? r.Phone ?? null,
    office_phone: r.office_phone ?? r["Office Phone"] ?? null,
    company: r.company ?? r.Company ?? null,
    status: r.status ?? r.Status ?? "lead",
  })).filter((r) => r.name);

  const { data, error } = await supabase.from("contacts").insert(records).select("id");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ count: data?.length ?? 0 });
}
