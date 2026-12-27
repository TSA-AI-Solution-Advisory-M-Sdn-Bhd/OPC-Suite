import { getAdminClient } from "@/lib/supabase/admin";

type EnsureArgs = {
  userId: string;
  email?: string | null;
  fullName?: string | null;
};

function deriveDefaultName(args: EnsureArgs): string | null {
  const name = String(args.fullName ?? "").trim();
  if (name) return name;
  const email = String(args.email ?? "").trim();
  if (!email) return null;
  return email.split("@")[0] || null;
}

export async function ensureUserDomainState(args: EnsureArgs): Promise<void> {
  const admin = getAdminClient();

  const { data: profile } = await admin
    .from("user_profiles")
    .select("id")
    .eq("id", args.userId)
    .limit(1)
    .maybeSingle();

  if (!profile) {
    await admin.from("user_profiles").insert({
      id: args.userId,
      full_name: deriveDefaultName(args),
    });
  }
}
