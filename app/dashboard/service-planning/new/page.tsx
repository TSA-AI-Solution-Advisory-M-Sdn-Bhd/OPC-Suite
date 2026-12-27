import { requireModule } from "@/lib/moduleGuard";
import { NewServiceJobView } from "@/modules/service-planning/views/NewServiceJobView";

export const metadata = { title: "New Service Job — OPC Suite" };

export default async function NewServiceJobPage() {
  await requireModule("service_planning");
  return <NewServiceJobView />;
}
