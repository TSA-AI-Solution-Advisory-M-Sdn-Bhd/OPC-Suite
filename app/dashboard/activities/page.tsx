import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { ActivitiesListView } from "@/modules/activities/views/ActivitiesListView";
import { requireModule } from "@/lib/moduleGuard";

export const metadata = { title: "Activities — OPC Suite" };

export default async function ActivitiesPage() {
  await requireModule("activities");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: activities }, { data: contacts }] = await Promise.all([
    supabase
      .from("activities")
      .select("*, contacts(id, name)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("contacts")
      .select("id, name")
      .eq("user_id", user.id)
      .order("name")
      .limit(200),
  ]);

  return (
    <ActivitiesListView
      initialActivities={(activities ?? []) as Parameters<typeof ActivitiesListView>[0]["initialActivities"]}
      contacts={contacts ?? []}
    />
  );
}
