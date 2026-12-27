import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(request, "accounting.write");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { entry_date, description, notes, lines } = body;

  const headerPayload: Record<string, unknown> = {};
  if (entry_date !== undefined) headerPayload.entry_date = entry_date;
  if (description !== undefined) headerPayload.description = description;
  if (notes !== undefined) headerPayload.notes = notes;

  if (lines && Array.isArray(lines) && lines.length >= 2) {
    const totalDebit = lines.reduce((s: number, l: { debit: number }) => s + Number(l.debit ?? 0), 0);
    const totalCredit = lines.reduce((s: number, l: { credit: number }) => s + Number(l.credit ?? 0), 0);

    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      return NextResponse.json({ error: "Journal entry must be balanced (debits = credits)" }, { status: 400 });
    }

    headerPayload.total_debit = totalDebit;
    headerPayload.total_credit = totalCredit;

    await supabase.from("journal_entry_lines").delete().eq("journal_entry_id", id);

    const { error: linesErr } = await supabase
      .from("journal_entry_lines")
      .insert(
        lines.map((l: { account_id: string; description?: string; debit: number; credit: number; contact_id?: string; project_id?: string }) => ({
          journal_entry_id: id,
          user_id: user.id,
          account_id: l.account_id,
          description: l.description || null,
          debit: Number(l.debit ?? 0),
          credit: Number(l.credit ?? 0),
          contact_id: l.contact_id || null,
          project_id: l.project_id || null,
        }))
      );

    if (linesErr) return NextResponse.json({ error: linesErr.message }, { status: 500 });
  }

  if (Object.keys(headerPayload).length > 0) {
    const { error } = await supabase
      .from("journal_entries")
      .update(headerPayload)
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const { data: full } = await supabase
    .from("journal_entries")
    .select("*, journal_entry_lines(*, accounts(code, name, type))")
    .eq("id", id)
    .single();

  return NextResponse.json(full);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireScope(req, "accounting.write");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  await supabase.from("journal_entry_lines").delete().eq("journal_entry_id", id);

  const { error } = await supabase
    .from("journal_entries")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return new NextResponse(null, { status: 204 });
}
