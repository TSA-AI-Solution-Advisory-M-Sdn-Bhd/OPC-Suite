import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("project_members")
    .select("*, employees(id, name, email, position), contacts:contact_id(id, name, company, email)")
    .eq("project_id", id)
    .eq("user_id", user.id)
    .order("is_lead", { ascending: false })
    .order("joined_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { member_type, employee_id, contact_id, role, is_lead } = body;

  if (!member_type) return NextResponse.json({ error: "member_type required" }, { status: 400 });

  const { data, error } = await supabase
    .from("project_members")
    .insert({
      user_id: user.id,
      project_id: id,
      member_type,
      employee_id: employee_id || null,
      contact_id: contact_id || null,
      role: role || "Member",
      is_lead: is_lead ?? false,
    })
    .select("*, employees(id, name, email, position), contacts:contact_id(id, name, company, email)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const memberId = searchParams.get("member_id");
  if (!memberId) return NextResponse.json({ error: "member_id required" }, { status: 400 });

  const { error } = await supabase
    .from("project_members")
    .delete()
    .eq("id", memberId)
    .eq("project_id", id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
