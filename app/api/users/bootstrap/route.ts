import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ensureUserDomainState } from "@/lib/user/ensure-user-state";

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await ensureUserDomainState({
    userId: user.id,
    email: user.email,
    fullName:
      (user.user_metadata?.full_name as string | undefined) ??
      (user.user_metadata?.display_name as string | undefined) ??
      (user.user_metadata?.name as string | undefined),
  });

  return NextResponse.json({ success: true });
}
