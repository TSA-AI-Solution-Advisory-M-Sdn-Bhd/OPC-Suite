import { requireModule } from "@/lib/moduleGuard";
import { ProjectListView } from "@/modules/projects/views/ProjectListView";

export default async function ProjectsPage() {
  await requireModule("projects");
  return <ProjectListView />;
}
