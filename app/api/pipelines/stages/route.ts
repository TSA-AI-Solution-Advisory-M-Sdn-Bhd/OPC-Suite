import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

/**
 * The workspace's own pipeline stages.
 *
 * Leads, deals and sales orders each have a user-defined stage list, managed in
 * Settings → Pipeline. Until now they were only readable through the Supabase
 * client from the dashboard, so API and MCP callers had no way to discover the
 * stages an order could be moved to — the built-in status enum was the only
 * visible vocabulary.
 */
export async function GET(request: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type");

  const ALLOWED = ["lead", "deal", "sales_order"];
  if (type && !ALLOWED.includes(type)) {
    return NextResponse.json(
      { error: `Unknown pipeline type '${type}'. Use one of: ${ALLOWED.join(", ")}` },
      { status: 400 }
    );
  }

  let query = supabase
    .from("pipeline_stages")
    .select("id, name, type, color, order_index, pipeline_id")
    .eq("user_id", user.id)
    .order("order_index", { ascending: true });

  if (type) query = query.eq("type", type);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}
