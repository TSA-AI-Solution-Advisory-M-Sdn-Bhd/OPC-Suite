import { ExpenseClaimDetailView } from "@/modules/expense-claims/views/ExpenseClaimDetailView";
import { requireModule } from "@/lib/moduleGuard";

export const metadata = { title: "Expense Claim Detail — OPC Suite" };

export default async function ExpenseClaimDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("expense_claims");
  const { id } = await params;
  return <ExpenseClaimDetailView claimId={id} />;
}
