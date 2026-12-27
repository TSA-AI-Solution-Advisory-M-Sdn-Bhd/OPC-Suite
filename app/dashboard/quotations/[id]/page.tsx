import { requireModule } from "@/lib/moduleGuard";
import { QuotationDetailView } from "@/modules/quotations/views/QuotationDetailView";

export default async function QuotationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("quotations");
  const { id } = await params;
  return <QuotationDetailView quotationId={id} />;
}
