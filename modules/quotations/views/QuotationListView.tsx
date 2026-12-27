"use client";

import { useState, useEffect, useCallback } from "react";
import { useCurrency } from "@/hooks/useCurrency";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import Link from "next/link";
import {
  FileText, Plus, Search, ChevronRight,
  Loader2, Send, Eye, CheckCircle2, XCircle,
  Clock, ArrowRightLeft, FileStack,
} from "lucide-react";

interface Quotation {
  id: string;
  quotation_number: string;
  title: string;
  contact_name: string | null;
  contact_company: string | null;
  status: string;
  currency: string;
  subtotal: number;
  discount_value: number;
  tax_amount: number;
  total: number;
  valid_until: string | null;
  created_at: string;
}

type StatusFilter = "all" | "draft" | "sent" | "viewed" | "accepted" | "rejected" | "expired" | "converted";

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "draft", label: "Draft" },
  { key: "sent", label: "Sent" },
  { key: "viewed", label: "Viewed" },
  { key: "accepted", label: "Accepted" },
  { key: "rejected", label: "Rejected" },
  { key: "expired", label: "Expired" },
  { key: "converted", label: "Converted" },
];

const STATUS_COLOR: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600",
  sent: "bg-blue-100 text-blue-700",
  viewed: "bg-amber-100 text-amber-700",
  accepted: "bg-green-100 text-green-700",
  rejected: "bg-red-100 text-red-600",
  expired: "bg-gray-100 text-gray-500",
  converted: "bg-indigo-100 text-indigo-700",
};

const STATUS_ICON: Record<string, React.ElementType> = {
  draft: FileText,
  sent: Send,
  viewed: Eye,
  accepted: CheckCircle2,
  rejected: XCircle,
  expired: Clock,
  converted: ArrowRightLeft,
};

export function QuotationListView() {
  const currency = useCurrency();
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());
      const res = await fetch(`/api/quotations?${params}`);
      if (!res.ok) throw new Error("Failed to load quotations");
      const json = await res.json();
      setQuotations(json.data ?? json);
    } catch {
      toast.error("Failed to load quotations");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => { load(); }, [load]);

  const stats = {
    total: quotations.length,
    draft: quotations.filter((q) => q.status === "draft").length,
    sent: quotations.filter((q) => q.status === "sent").length,
    accepted: quotations.filter((q) => q.status === "accepted").length,
    totalValue: quotations.reduce((sum, q) => sum + Number(q.total), 0),
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="crm-title text-2xl font-semibold text-slate-900 flex items-center gap-2">
            <FileStack className="h-6 w-6 text-indigo-600" />
            Quotations & Proposals
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">Create and manage client quotations</p>
        </div>
        <Link href="/dashboard/quotations/new">
          <Button className="bg-indigo-600 hover:bg-indigo-700 text-white">
            <Plus className="h-4 w-4 mr-2" />
            New Quotation
          </Button>
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        {[
          { label: "Total", value: stats.total, color: "text-slate-900" },
          { label: "Draft", value: stats.draft, color: "text-slate-500" },
          { label: "Sent", value: stats.sent, color: "text-blue-600" },
          { label: "Accepted", value: stats.accepted, color: "text-green-600" },
          { label: "Total Value", value: `${currency} ${stats.totalValue.toFixed(2)}`, color: "text-indigo-600" },
        ].map((stat) => (
          <div key={stat.label} className="crm-shell rounded-xl p-4">
            <div className={`text-xl font-bold ${stat.color}`}>{stat.value}</div>
            <div className="text-xs text-slate-500 mt-0.5">{stat.label}</div>
          </div>
        ))}
      </div>

      {/* Status Tabs */}
      <div className="flex gap-1 bg-slate-100 rounded-xl p-1 overflow-x-auto">
        {STATUS_FILTERS.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setStatusFilter(key)}
            className={`px-3 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
              statusFilter === key
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <Input
          placeholder="Search quotations…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex items-center gap-2 text-slate-500 text-sm p-6">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading quotations…
        </div>
      ) : quotations.length === 0 ? (
        <div className="text-center py-16 text-slate-400">
          <FileStack className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p>No quotations found</p>
          <Link href="/dashboard/quotations/new">
            <Button size="sm" className="mt-3 bg-indigo-600 hover:bg-indigo-700 text-white">
              <Plus className="h-4 w-4 mr-1" /> Create your first quotation
            </Button>
          </Link>
        </div>
      ) : (
        <div className="crm-shell rounded-2xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50">
                <th className="text-left p-3 font-medium text-slate-600">Quotation #</th>
                <th className="text-left p-3 font-medium text-slate-600">Title</th>
                <th className="text-left p-3 font-medium text-slate-600">Client</th>
                <th className="text-left p-3 font-medium text-slate-600">Amount</th>
                <th className="text-left p-3 font-medium text-slate-600">Status</th>
                <th className="text-left p-3 font-medium text-slate-600">Valid Until</th>
                <th className="text-left p-3 font-medium text-slate-600">Created</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {quotations.map((q) => {
                const Icon = STATUS_ICON[q.status] ?? FileText;
                return (
                  <tr key={q.id} className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors">
                    <td className="p-3">
                      <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded font-mono">
                        {q.quotation_number}
                      </code>
                    </td>
                    <td className="p-3 max-w-xs">
                      <span className="truncate block font-medium text-slate-800">{q.title}</span>
                    </td>
                    <td className="p-3">
                      <div className="text-slate-700">{q.contact_name ?? "—"}</div>
                      {q.contact_company && (
                        <div className="text-xs text-slate-400">{q.contact_company}</div>
                      )}
                    </td>
                    <td className="p-3 font-medium text-slate-900">
                      {q.currency} {Number(q.total).toFixed(2)}
                    </td>
                    <td className="p-3">
                      <Badge className={`text-xs gap-1 ${STATUS_COLOR[q.status] ?? ""}`}>
                        <Icon className="h-3 w-3" />
                        {q.status}
                      </Badge>
                    </td>
                    <td className="p-3 text-slate-500 text-xs">
                      {q.valid_until ? new Date(q.valid_until).toLocaleDateString() : "—"}
                    </td>
                    <td className="p-3 text-slate-500 text-xs">
                      {new Date(q.created_at).toLocaleDateString()}
                    </td>
                    <td className="p-3">
                      <Link href={`/dashboard/quotations/${q.id}`}>
                        <Button size="sm" variant="ghost" className="text-indigo-600 hover:text-indigo-700">
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
