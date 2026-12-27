import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { ContactListClient } from "@/modules/contacts/views/ContactListView";
import { requireModule } from "@/lib/moduleGuard";

export default async function ContactsPage() {
  await requireModule("contacts");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: contacts } = await supabase
    .from("contacts")
    .select("*, contact_social_handles(*)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div className="crm-shell flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl p-4 sm:p-5">
        <div className="min-w-0">
          <h1 className="crm-title text-xl sm:text-2xl font-semibold text-slate-900">Contacts</h1>
          <p className="mt-1 text-sm text-slate-500">{contacts?.length ?? 0} contacts in your CRM</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button asChild className="rounded-xl bg-indigo-600 shadow-md shadow-indigo-500/30 hover:bg-indigo-700 w-full sm:w-auto">
            <Link href="/dashboard/contacts/new">
              <Plus className="h-4 w-4 mr-2" />
              Add Contact
            </Link>
          </Button>
        </div>
      </div>
      <ContactListClient initialContacts={contacts ?? []} />
    </div>
  );
}
