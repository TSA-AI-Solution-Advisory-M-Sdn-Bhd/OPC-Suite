import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireScope(req, "quotations.write");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data: quotation, error: fetchErr } = await supabase
    .from("quotations")
    .select("status")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (fetchErr || !quotation) {
    return NextResponse.json({ error: "Quotation not found" }, { status: 404 });
  }

  if (quotation.status !== "draft") {
    return NextResponse.json(
      { error: "Only draft quotations can be sent" },
      { status: 422 }
    );
  }

  const { data: updated, error } = await supabase
    .from("quotations")
    .update({ status: "sent", sent_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(updated);
}
