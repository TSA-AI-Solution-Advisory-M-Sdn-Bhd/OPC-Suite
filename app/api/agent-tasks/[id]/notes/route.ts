import { NextRequest, NextResponse } from "next/server";
import { requireScope } from "@/lib/auth/requireScope";
import type { Json } from "@/types/database";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

interface NoteEntry {
  agent: string;
  note: string;
  at: string;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireScope(req, "agent-tasks.write");
  if (denied) return denied;

  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (!note) return NextResponse.json({ error: "note required" }, { status: 400 });

  const agent =
    typeof body.agent_name === "string" && body.agent_name.trim()
      ? body.agent_name.trim()
      : "unknown";

  const { data: current, error: fetchErr } = await supabase
    .from("agent_tasks")
    .select("notes")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 });
  if (!current) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const existing = Array.isArray(current.notes)
    ? (current.notes as unknown as NoteEntry[])
    : [];
  const next: NoteEntry[] = [
    ...existing,
    { agent, note, at: new Date().toISOString() },
  ];

  const { data, error } = await supabase
    .from("agent_tasks")
    .update({ notes: next as unknown as Json })
    .eq("id", id)
    .eq("user_id", user.id)
    .select("*")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
