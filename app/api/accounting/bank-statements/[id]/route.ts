import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(req, "accounting.read");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data: stmt } = await supabase
    .from("bank_statements")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (!stmt) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data: txns } = await supabase
    .from("bank_transactions")
    .select("*")
    .eq("statement_id", id)
    .order("transaction_date", { ascending: true });

  return NextResponse.json({ ...stmt, transactions: txns ?? [] });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(req, "accounting.write");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { error } = await supabase.from("bank_statements").delete().eq("id", id).eq("user_id", user.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return new NextResponse(null, { status: 204 });
}
