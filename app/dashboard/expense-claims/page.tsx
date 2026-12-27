import { ExpenseClaimsDashboardView } from "@/modules/expense-claims/views/ExpenseClaimsDashboardView";
import { requireModule } from "@/lib/moduleGuard";

export const metadata = { title: "Expense Claims — OPC Suite" };

export default async function ExpenseClaimsPage() {
  await requireModule("expense_claims");
  return <ExpenseClaimsDashboardView />;
}
