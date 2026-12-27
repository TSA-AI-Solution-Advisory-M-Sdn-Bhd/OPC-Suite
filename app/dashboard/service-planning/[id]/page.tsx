import { requireModule } from "@/lib/moduleGuard";
import { ServiceJobDetailView } from "@/modules/service-planning/views/ServiceJobDetailView";

export const metadata = { title: "Service Job — OPC Suite" };

export default async function ServiceJobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireModule("service_planning");
  const { id } = await params;
  return <ServiceJobDetailView jobId={id} />;
}
