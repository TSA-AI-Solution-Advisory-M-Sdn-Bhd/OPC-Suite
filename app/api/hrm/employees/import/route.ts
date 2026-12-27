import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function POST(req: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await req.json();
  const rows = (body.rows ?? []) as Record<string, string>[];
  if (!rows.length) return NextResponse.json({ error: "No rows" }, { status: 400 });

  const { count } = await supabase
    .from("employees")
    .select("*", { count: "exact", head: true })
    .eq("user_id", user.id);

  let seq = (count ?? 0) + 1;

  const records = rows
    .map((r) => {
      const name = r.name ?? r.Name ?? "";
      if (!name) return null;

      const employeeId = r.employee_id ?? r.Employee_ID ?? `EMP-${String(seq++).padStart(3, "0")}`;

      return {
        user_id: user.id,
        employee_id: employeeId,
        name,
        email: r.email ?? r.Email ?? null,
        phone: r.phone ?? r.Phone ?? null,
        position: r.position ?? r.Position ?? r.job_title ?? r.Job_Title ?? null,
        department: r.department ?? r.Department ?? null,
        department_id: null as string | null,
        status: (r.status ?? r.Status ?? "active").toLowerCase(),
        join_date: r.join_date ?? r.Join_Date ?? r.hire_date ?? r.Hire_Date ?? null,
        basic_salary: (r.basic_salary ?? r.Basic_Salary ?? r.base_salary ?? r.Base_Salary) != null
          ? Number(r.basic_salary ?? r.Basic_Salary ?? r.base_salary ?? r.Base_Salary)
          : 0,
      };
    })
    .filter(Boolean);

  if (!records.length) return NextResponse.json({ error: "No valid rows" }, { status: 400 });

  const { data, error } = await supabase.from("employees").insert(records as never).select("id");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ count: data?.length ?? 0 });
}
