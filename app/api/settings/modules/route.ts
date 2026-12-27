/**
 * Read-only endpoint that returns the current user's `module_settings`.
 *
 * Consumed by:
 *   - /dashboard/settings/developer (AI Connections wizard) to filter the
 *     scope-group list down to modules the user actually has enabled.
 *
 * We deliberately do NOT expose a PATCH here — module toggles still go through
 * the existing `/dashboard/settings/modules` upsert which lives client-side.
 */
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("user_profiles")
    .select("module_settings")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    module_settings: (data?.module_settings as Record<string, boolean> | null) ?? {},
  });
}
