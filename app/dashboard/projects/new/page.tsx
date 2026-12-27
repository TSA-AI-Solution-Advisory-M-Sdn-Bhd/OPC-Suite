import { requireModule } from "@/lib/moduleGuard";
import { NewProjectView } from "@/modules/projects/views/NewProjectView";

export default async function NewProjectPage() {
  await requireModule("projects");
  return <NewProjectView />;
}
