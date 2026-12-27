import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { NotesListView } from "@/modules/notes/views/NotesListView";
import { requireModule } from "@/lib/moduleGuard";

export const metadata = { title: "Notes — OPC Suite" };

export default async function NotesPage() {
  await requireModule("notes");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: notes }, { data: contacts }] = await Promise.all([
    supabase
      .from("notes")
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
    <NotesListView
      initialNotes={(notes ?? []) as Parameters<typeof NotesListView>[0]["initialNotes"]}
      contacts={contacts ?? []}
    />
  );
}
