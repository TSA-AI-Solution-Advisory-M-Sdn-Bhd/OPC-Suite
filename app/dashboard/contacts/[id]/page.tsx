import { createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import { ContactProfile } from "@/modules/contacts/views/ContactProfileView";
import { requireModule } from "@/lib/moduleGuard";

export default async function ContactDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("contacts");
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: contact } = await supabase
    .from("contacts")
    .select("*, contact_social_handles(*), contact_documents(*)")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (!contact) notFound();

  const [
    activitiesResult, dealsResult, commsResult, notesResult, projectsResult,
    serviceJobsResult, salesOrdersResult, quotationsResult, meetingsResult,
    callsResult, paymentsResult, claimsResult, ordersResult,
  ] = await Promise.all([
    supabase.from("activities").select("*").eq("contact_id", id).order("created_at", { ascending: false }).limit(50),
    supabase.from("deals").select("*, pipeline_stages(name)").eq("contact_id", id).order("created_at", { ascending: false }),
    supabase.from("communications").select("*").eq("contact_id", id).order("created_at", { ascending: false }).limit(20),
    supabase.from("notes").select("*").eq("contact_id", id).eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("projects").select("id, project_number, title, status, progress").eq("contact_id", id).eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("service_jobs").select("id, title, status, priority, scheduled_date, scheduled_start, scheduled_end, service_type").eq("contact_id", id).eq("user_id", user.id).order("scheduled_date", { ascending: false }),
    supabase.from("sales_orders").select("id, so_number, status, total, currency, delivery_date, created_at").eq("contact_id", id).eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("quotations").select("id, quotation_number, status, total, currency, valid_until, created_at").eq("contact_id", id).eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("meetings").select("id, daily_room_name, started_at, ended_at, status, transcript").eq("contact_id", id).eq("user_id", user.id).order("started_at", { ascending: false }),
    supabase.from("calls").select("id, direction, status, created_at, duration, transcript").eq("contact_id", id).eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("payment_records").select("id, direction, amount, currency, method, reference, paid_at").eq("contact_id", id).eq("user_id", user.id).order("paid_at", { ascending: false }),
    supabase.from("claims").select("id, claim_number, status, claim_type, amount_claimed, currency, created_at").eq("contact_id", id).eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("orders").select("id, status, total, created_at").eq("contact_id", id).eq("user_id", user.id).order("created_at", { ascending: false }),
  ]);

  return (
    <ContactProfile
      contact={contact}
      activities={activitiesResult.data ?? []}
      deals={dealsResult.data ?? []}
      communications={commsResult.data ?? []}
      initialNotes={(notesResult.data ?? []) as Array<{ id: string; content: string; source: "user" | "ai"; note_type: string; created_at: string; updated_at: string }>}
      projects={projectsResult.data ?? []}
      serviceJobs={serviceJobsResult.data ?? []}
      salesOrders={salesOrdersResult.data ?? []}
      quotations={quotationsResult.data ?? []}
      meetings={meetingsResult.data ?? []}
      calls={callsResult.data ?? []}
      payments={paymentsResult.data ?? []}
      claims={claimsResult.data ?? []}
      orders={ordersResult.data ?? []}
    />
  );
}
