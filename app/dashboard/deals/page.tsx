import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { DealsListView } from "@/modules/deals/views/DealsListView";
import { requireModule } from "@/lib/moduleGuard";

export const metadata = { title: "Deals — OPC Suite" };

export default async function DealsPage() {
  await requireModule("deals");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: deals }, { data: contacts }, { data: stages }] = await Promise.all([
    supabase
      .from("deals")
      .select("*, contacts(id, name, email), pipeline_stages(id, name, color)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("contacts")
      .select("id, name, email")
      .eq("user_id", user.id)
      .order("name")
      .limit(200),
    supabase
      .from("pipeline_stages")
      .select("id, name, color, order_index")
      .eq("user_id", user.id)
      .eq("type", "deal")
      .order("order_index"),
  ]);

  return (
    <DealsListView
      initialDeals={(deals ?? []) as Parameters<typeof DealsListView>[0]["initialDeals"]}
      contacts={contacts ?? []}
      stages={stages ?? []}
    />
  );
}
