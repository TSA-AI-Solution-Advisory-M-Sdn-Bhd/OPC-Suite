import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { EmployeeDetailView } from "@/modules/hrm/views/EmployeeDetailView";
import { requireModule } from "@/lib/moduleGuard";

export const metadata = { title: "Employee Detail — OPC Suite" };

export default async function EmployeeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireModule("hrm");
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: employee } = await supabase
    .from("employees")
    .select("*, departments!employees_department_id_fkey(id, name)")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (!employee) redirect("/dashboard/hrm");

  return <EmployeeDetailView employee={employee} />;
}
