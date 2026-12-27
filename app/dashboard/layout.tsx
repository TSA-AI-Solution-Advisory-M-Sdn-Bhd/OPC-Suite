export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { ModuleDisabledNotice } from "@/components/dashboard/ModuleDisabledNotice";
import { DashboardShell } from "./dashboard-shell";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("full_name, onboarding_completed")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.onboarding_completed === false) {
    redirect("/onboarding");
  }

  return (
    <DashboardShell
      userEmail={user.email}
      userName={profile?.full_name ?? undefined}
    >
      <Suspense fallback={null}>
        <ModuleDisabledNotice />
      </Suspense>
      {children}
    </DashboardShell>
  );
}
