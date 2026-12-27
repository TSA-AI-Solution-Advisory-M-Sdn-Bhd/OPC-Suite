import { ReturnDetailView } from "@/modules/returns/views/ReturnDetailView";
import { requireModule } from "@/lib/moduleGuard";

export const metadata = { title: "Return Detail — OPC Suite" };

export default async function ReturnDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("return_goods");
  const { id } = await params;
  return <ReturnDetailView claimId={id} />;
}
