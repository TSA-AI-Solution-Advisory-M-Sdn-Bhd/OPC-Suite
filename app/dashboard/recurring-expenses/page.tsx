import { redirect } from "next/navigation";

export default function RecurringExpensesPage() {
  redirect("/dashboard/accounting?tab=recurring-expenses");
}
