import { NextRequest, NextResponse } from "next/server";
import { sanitizeHrmBody } from "@/lib/hrm/sanitize";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const raw = (await request.json()) as Record<string, unknown>;

  // leave_requests has a small, fixed column set — notably no `notes`. Without
  // this check an unknown key reached PostgREST and came back as
  // "Could not find the 'notes' column of 'leave_requests'".
  const LEAVE_WRITABLE_FIELDS = new Set([
    "employee_id", "leave_type", "start_date", "end_date", "reason", "status",
    "days", "approved_by",
  ]);
  const unknown = Object.keys(raw).filter((k) => !LEAVE_WRITABLE_FIELDS.has(k));
  if (unknown.length > 0) {
    return NextResponse.json(
      {
        error: `Unknown or read-only fields: ${unknown.join(", ")}. A leave entry stores only the employee's own \`reason\` — there is no decision-note column.`,
      },
      { status: 400 }
    );
  }

  const body = sanitizeHrmBody(raw);

  // OPC workflow: only `status: "cancelled"` is meaningful here. The legacy
  // pending → approved → balance-deduct transition is gone (the deduction
  // now happens at insert in /api/hrm/leave POST). Other field updates pass
  // through but are not used by the current UI.
  const { data, error } = await supabase
    .from("leave_requests")
    .update({ ...body, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .select("*, employees(id, name)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { error } = await supabase
    .from("leave_requests")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
