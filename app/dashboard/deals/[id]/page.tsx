import { createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ArrowLeft, DollarSign, Calendar, TrendingUp, User, CheckCircle } from "lucide-react";
import Link from "next/link";
import { formatCurrency, formatDate } from "@/lib/utils";
import { DealActions } from "@/components/crm/deal-actions";
import { requireModule } from "@/lib/moduleGuard";

export default async function DealDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("deals");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { id } = await params;

  const { data: deal } = await supabase
    .from("deals")
    .select("*, contacts(id, name, email, phone), pipeline_stages(name, color)")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (!deal) notFound();

  const { data: activities } = await supabase
    .from("activities")
    .select("*")
    .eq("deal_id", id)
    .order("created_at", { ascending: false })
    .limit(10);

  const statusColors: Record<string, string> = {
    open: "bg-blue-100 text-blue-700",
    won: "bg-green-100 text-green-700",
    lost: "bg-red-100 text-red-700",
    on_hold: "bg-yellow-100 text-yellow-700",
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <Link href="/dashboard/deals">
            <Button variant="ghost" size="sm" className="gap-1.5">
              <ArrowLeft className="w-4 h-4" />Back
            </Button>
          </Link>
          <div>
            <h1 className="text-xl font-bold text-slate-900">{deal.title}</h1>
            <div className="flex items-center gap-2 mt-1">
              <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${statusColors[deal.status] ?? "bg-gray-100 text-gray-600"}`}>
                {deal.status}
              </span>
              {deal.pipeline_stages && (
                <span className="text-xs text-slate-500">Stage: {deal.pipeline_stages.name}</span>
              )}
            </div>
          </div>
        </div>
        <DealActions dealId={id} currentStatus={deal.status} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-slate-400 text-xs mb-1">
            <DollarSign className="w-3.5 h-3.5" />Deal Value
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {formatCurrency(deal.value ?? 0, deal.currency)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-slate-400 text-xs mb-1">
            <TrendingUp className="w-3.5 h-3.5" />Win Probability
          </div>
          <div className="text-2xl font-bold text-slate-900">{deal.probability ?? 0}%</div>
          <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2">
            <div
              className="h-1.5 rounded-full bg-gradient-to-r from-blue-400 to-indigo-500"
              style={{ width: `${deal.probability ?? 0}%` }}
            />
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-slate-400 text-xs mb-1">
            <Calendar className="w-3.5 h-3.5" />Expected Close
          </div>
          <div className="text-lg font-semibold text-slate-900">
            {deal.expected_close_date ? formatDate(deal.expected_close_date) : "Not set"}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-4">
          {deal.contacts && (
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
                <User className="w-4 h-4" />Contact
              </h3>
              <Link href={`/dashboard/contacts/${deal.contacts.id}`}>
                <div className="flex items-center gap-3 p-2 rounded-lg hover:bg-slate-50 transition-colors">
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-purple-400 to-indigo-500 flex items-center justify-center text-white text-sm font-bold">
                    {(deal.contacts.name ?? "?")[0]}
                  </div>
                  <div>
                    <div className="font-medium text-slate-900">{deal.contacts.name}</div>
                    <div className="text-xs text-slate-400">{deal.contacts.email}</div>
                  </div>
                </div>
              </Link>
            </div>
          )}

          {deal.description && (
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-semibold text-slate-700 mb-2">Notes</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{deal.description}</p>
            </div>
          )}

          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-700">Activities</h3>
              <Link href={`/dashboard/activities/new?deal_id=${id}`}>
                <Button size="sm" variant="outline" className="text-xs h-7">+ Add</Button>
              </Link>
            </div>
            {activities?.length ? (
              <div className="space-y-2">
                {activities.map((a) => (
                  <div key={a.id} className="flex items-start gap-3 text-sm p-2 rounded-lg hover:bg-slate-50">
                    {a.status === "completed" ? (
                      <CheckCircle className="w-4 h-4 text-green-500 mt-0.5 shrink-0" />
                    ) : (
                      <div className="w-4 h-4 rounded-full border-2 border-slate-300 mt-0.5 shrink-0" />
                    )}
                    <div>
                      <div className="font-medium text-slate-800">{a.title}</div>
                      {a.due_date && <div className="text-xs text-slate-400">{formatDate(a.due_date)}</div>}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">No activities yet</p>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <h3 className="text-sm font-semibold text-slate-700 mb-3">Details</h3>
            <dl className="space-y-2.5">
              <div>
                <dt className="text-xs text-slate-400">Created</dt>
                <dd className="text-sm text-slate-700">{formatDate(deal.created_at)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Last Updated</dt>
                <dd className="text-sm text-slate-700">{formatDate(deal.updated_at)}</dd>
              </div>
            </dl>
          </div>

        </div>
      </div>
    </div>
  );
}
