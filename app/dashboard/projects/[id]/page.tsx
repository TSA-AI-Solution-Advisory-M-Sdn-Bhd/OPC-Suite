import { requireModule } from "@/lib/moduleGuard";
import { ProjectDetailView } from "@/modules/projects/views/ProjectDetailView";

export default async function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("projects");
  const { id } = await params;
  return <ProjectDetailView projectId={id} />;
}
