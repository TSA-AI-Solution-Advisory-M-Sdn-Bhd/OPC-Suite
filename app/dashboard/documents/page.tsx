import { requireModule } from "@/lib/moduleGuard";
import { DocumentsDashboardView } from "@/modules/documents/views/DocumentsDashboardView";

export const metadata = { title: "Documents — OPC Suite" };

export default async function DocumentsPage() {
  await requireModule("documents");
  return <DocumentsDashboardView />;
}
