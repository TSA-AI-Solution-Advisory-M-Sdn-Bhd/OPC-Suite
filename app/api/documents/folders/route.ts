import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(req: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(req.url);
  const parentId = searchParams.get("parent_id");

  let query = supabase
    .from("document_folders")
    .select("*")
    .eq("user_id", user.id)
    .order("name", { ascending: true });

  if (parentId === "root" || parentId === null || parentId === "") {
    query = query.is("parent_id", null);
  } else {
    query = query.eq("parent_id", parentId);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(req: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await req.json().catch(() => ({}));
  const name = (body.name as string)?.trim();
  if (!name) return NextResponse.json({ error: "Name is required" }, { status: 400 });

  const parentId = body.parent_id || null;
  const color = body.color || "#6366f1";

  const { data, error } = await supabase
    .from("document_folders")
    .insert({
      user_id: user.id,
      name,
      parent_id: parentId,
      color,
    })
    .select()
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json({ error: "A folder with this name already exists here" }, { status: 409 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data, { status: 201 });
}
