import { redirect } from "next/navigation";

export default function LoansPage() {
  redirect("/dashboard/accounting?tab=loans");
}
