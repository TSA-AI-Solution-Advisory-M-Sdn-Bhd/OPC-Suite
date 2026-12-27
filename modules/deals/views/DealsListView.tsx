"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  TrendingUp, Search, Filter, DollarSign, CheckCircle, XCircle, Clock, Trash2, Loader2,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import Link from "next/link";

interface Deal {
  id: string;
  title: string;
  value: number | null;
  currency: string;
  status: string;
  expected_close_date: string | null;
  notes: string | null;
  created_at: string;
  contacts: { id: string; name: string; email: string | null } | null;
  pipeline_stages: { id: string; name: string; color: string | null } | null;
}

interface Props {
  initialDeals: Deal[];
  contacts: { id: string; name: string; email: string | null }[];
  stages: { id: string; name: string; color: string | null; order_index: number | null }[];
}

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  open: { label: "Open", color: "bg-blue-100 text-blue-700", icon: Clock },
  won: { label: "Won", color: "bg-green-100 text-green-700", icon: CheckCircle },
  lost: { label: "Lost", color: "bg-red-100 text-red-700", icon: XCircle },
};

export function DealsListView({ initialDeals, contacts, stages }: Props) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [deals, setDeals] = useState(initialDeals);
  const [dealToDelete, setDealToDelete] = useState<Deal | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function deleteDeal() {
    if (!dealToDelete) return;
    setDeleting(true);
    const res = await fetch(`/api/deals/${dealToDelete.id}`, { method: "DELETE" });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      toast.error(body?.error ?? "Failed to delete deal");
      setDeleting(false);
      return;
    }
    setDeals((prev) => prev.filter((d) => d.id !== dealToDelete.id));
    setDealToDelete(null);
    setDeleting(false);
    toast.success("Deal deleted");
    router.refresh();
  }

  const filtered = useMemo(() => {
    let list = deals;
    if (statusFilter !== "all") list = list.filter((d) => d.status === statusFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (d) =>
          d.title.toLowerCase().includes(q) ||
          d.contacts?.name.toLowerCase().includes(q) ||
          d.pipeline_stages?.name.toLowerCase().includes(q)
      );
    }
    return list;
  }, [deals, search, statusFilter]);

  const totalValue = deals.reduce((s, d) => s + Number(d.value ?? 0), 0);
  const openValue = deals.filter((d) => d.status === "open").reduce((s, d) => s + Number(d.value ?? 0), 0);
  const wonValue = deals.filter((d) => d.status === "won").reduce((s, d) => s + Number(d.value ?? 0), 0);
  const lostValue = initialDeals.filter((d) => d.status === "lost").reduce((s, d) => s + Number(d.value ?? 0), 0);

  const defaultCurrency = initialDeals[0]?.currency ?? "MYR";
  const fmt = (v: number) => `${defaultCurrency} ${v.toLocaleString()}`;

  const kpi = [
    { label: "Total Deals", value: initialDeals.length, sub: fmt(totalValue), color: "text-indigo-600", bg: "bg-indigo-50" },
    { label: "Open", value: initialDeals.filter((d) => d.status === "open").length, sub: fmt(openValue), color: "text-blue-600", bg: "bg-blue-50" },
    { label: "Won", value: initialDeals.filter((d) => d.status === "won").length, sub: fmt(wonValue), color: "text-green-600", bg: "bg-green-50" },
    { label: "Lost", value: initialDeals.filter((d) => d.status === "lost").length, sub: fmt(lostValue), color: "text-red-600", bg: "bg-red-50" },
  ];

  return (
    <div className="space-y-6">
      <div className="crm-shell flex items-center justify-between rounded-2xl p-5">
        <div>
          <h1 className="crm-title text-2xl font-semibold text-slate-900">Deals</h1>
          <p className="mt-1 text-sm text-slate-500">{initialDeals.length} deals in your pipeline</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        {kpi.map((k) => (
          <Card key={k.label} className="border-slate-200/80 rounded-2xl">
            <CardContent className="p-4">
              <div className={cn("inline-flex p-2 rounded-lg mb-2", k.bg)}>
                <DollarSign className={cn("h-4 w-4", k.color)} />
              </div>
              <div className="text-2xl font-bold text-slate-900">{k.value}</div>
              <div className="text-xs text-slate-500">{k.label}</div>
              <div className={cn("text-xs font-medium mt-1", k.color)}>{k.sub}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
        <div className="relative flex-1 w-full sm:max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search deals..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 rounded-xl"
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          {["all", "open", "won", "lost"].map((s) => (
            <Button
              key={s}
              variant={statusFilter === s ? "default" : "outline"}
              size="sm"
              className="rounded-xl capitalize"
              onClick={() => setStatusFilter(s)}
            >
              {s === "all" ? "All" : STATUS_CONFIG[s]?.label ?? s}
            </Button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
              <th className="pb-3 pr-4">Deal</th>
              <th className="pb-3 pr-4">Contact</th>
              <th className="pb-3 pr-4">Stage</th>
              <th className="pb-3 pr-4 text-right">Value</th>
              <th className="pb-3 pr-4">Status</th>
              <th className="pb-3">Close Date</th>
              <th className="pb-3 w-10"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((deal) => {
              const cfg = STATUS_CONFIG[deal.status] ?? STATUS_CONFIG.open;
              return (
                <tr key={deal.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 pr-4">
                    <Link href={`/dashboard/deals/${deal.id}`} className="block hover:bg-slate-50/50 rounded-lg -m-1 p-1">
                      <div className="font-medium text-slate-900 hover:text-indigo-600">{deal.title}</div>
                      <div className="text-xs text-slate-400">{new Date(deal.created_at).toLocaleDateString()}</div>
                    </Link>
                  </td>
                  <td className="py-3 pr-4">
                    {deal.contacts ? (
                      <Link href={`/dashboard/contacts/${deal.contacts.id}`} className="text-indigo-600 hover:underline">
                        {deal.contacts.name}
                      </Link>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="py-3 pr-4">
                    {deal.pipeline_stages ? (() => {
                      const stageColor = deal.pipeline_stages.color ?? "#94a3b8";
                      return (
                        <Badge className="rounded-full text-xs" style={{ backgroundColor: stageColor + "20", color: stageColor, border: `1px solid ${stageColor}40` }}>
                          {deal.pipeline_stages.name}
                        </Badge>
                      );
                    })() : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="py-3 pr-4 text-right font-semibold text-slate-900">
                    {deal.value != null ? `${deal.currency} ${Number(deal.value).toLocaleString()}` : "—"}
                  </td>
                  <td className="py-3 pr-4">
                    <Badge className={cn("rounded-full text-xs", cfg.color)}>{cfg.label}</Badge>
                  </td>
                  <td className="py-3 text-slate-600">
                    {deal.expected_close_date ? new Date(deal.expected_close_date).toLocaleDateString() : "—"}
                  </td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      aria-label={`Delete ${deal.title}`}
                      title="Delete deal"
                      onClick={() => setDealToDelete(deal)}
                      className="p-1.5 rounded-lg text-slate-300 hover:text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="py-12 text-center text-slate-400">No deals found</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <AlertDialog
        open={dealToDelete !== null}
        onOpenChange={(open) => { if (!open && !deleting) setDealToDelete(null); }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this deal?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes{" "}
              <span className="font-medium text-slate-800">{dealToDelete?.title}</span>.
              Any quotation or sales order raised from it is kept. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); deleteDeal(); }}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
            >
              {deleting ? (<><Loader2 className="h-4 w-4 animate-spin mr-1.5" /> Deleting…</>) : "Delete deal"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
