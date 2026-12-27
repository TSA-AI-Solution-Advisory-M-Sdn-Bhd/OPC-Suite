import { requireModule } from "@/lib/moduleGuard";
import { QuotationFormView } from "@/modules/quotations/views/QuotationFormView";

export const metadata = { title: "New Quotation | MyOPC" };

export default async function NewQuotationPage() {
  await requireModule("quotations");
  return <QuotationFormView />;
}
