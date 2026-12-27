import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * The request's Supabase client and signed-in user, from the session cookie
 * or a personal access token. `user` is null when the caller is anonymous.
 */
export async function getAuthUser() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

export function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
