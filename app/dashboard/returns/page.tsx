import { ReturnsDashboardView } from "@/modules/returns/views/ReturnsDashboardView";
import { requireModule } from "@/lib/moduleGuard";

export const metadata = { title: "Returns — OPC Suite" };

export default async function ReturnsPage() {
  await requireModule("return_goods");
  return <ReturnsDashboardView />;
}
