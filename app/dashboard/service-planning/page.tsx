import { requireModule } from "@/lib/moduleGuard";
import { ServicePlanningPageClient } from "./client";

export const metadata = { title: "Service Planning — OPC Suite" };

export default async function ServicePlanningPage() {
  await requireModule("service_planning");
  return <ServicePlanningPageClient />;
}
