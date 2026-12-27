import { requireModule } from "@/lib/moduleGuard";
import { NewActivityForm } from "./NewActivityForm";

export default async function NewActivityPage() {
  await requireModule("activities");
  return <NewActivityForm />;
}
