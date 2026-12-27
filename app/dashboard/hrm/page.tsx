import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { HrmDashboardView } from "@/modules/hrm/views/HrmDashboardView";
import { requireModule } from "@/lib/moduleGuard";

export const metadata = { title: "HRM — OPC Suite" };

export default async function HrmPage() {
  await requireModule("hrm");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return <HrmDashboardView />;
}
