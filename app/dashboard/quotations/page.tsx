import { requireModule } from "@/lib/moduleGuard";
import { QuotationListView } from "@/modules/quotations/views/QuotationListView";

export const metadata = { title: "Quotations | MyOPC" };

export default async function QuotationsPage() {
  await requireModule("quotations");
  return <QuotationListView />;
}
