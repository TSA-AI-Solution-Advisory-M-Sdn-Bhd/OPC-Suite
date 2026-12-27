import { requireModule } from "@/lib/moduleGuard";
import { NewDealForm } from "./NewDealForm";

export default async function NewDealPage() {
  await requireModule("deals");
  return <NewDealForm />;
}
