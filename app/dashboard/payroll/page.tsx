import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { PayrollDashboardView } from "@/modules/payroll/views/PayrollDashboardView";
import { requireModule } from "@/lib/moduleGuard";

export const metadata = { title: "Payroll — OPC Suite" };

export default async function PayrollPage() {
  await requireModule("payroll");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return <PayrollDashboardView />;
}
