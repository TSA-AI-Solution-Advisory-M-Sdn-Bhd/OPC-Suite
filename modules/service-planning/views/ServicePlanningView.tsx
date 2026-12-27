"use client";

import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Plus,
  Search,
  Loader2,
  CalendarClock,
  MapPin,
  Users,
  Calendar as CalendarIcon,
  List,
} from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

/* eslint-disable @typescript-eslint/no-explicit-any */

const STATUS_COLOR: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700",
  scheduled: "bg-blue-100 text-blue-700",
  in_progress: "bg-amber-100 text-amber-700",
  completed: "bg-green-100 text-green-700",
  cancelled: "bg-red-100 text-red-700",
};

const PRIORITY_COLOR: Record<string, string> = {
  low: "bg-slate-50 text-slate-600",
  normal: "bg-blue-50 text-blue-600",
  high: "bg-orange-50 text-orange-600",
  urgent: "bg-red-50 text-red-600",
};

interface ServicePlanningViewProps {
  calendarSlot?: React.ReactNode;
}

export function ServicePlanningView({ calendarSlot }: ServicePlanningViewProps) {
  const supabase = createClient();
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"list" | "calendar">("list");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [search, setSearch] = useState("");

  const loadJobs = useCallback(async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (priorityFilter !== "all") params.set("priority", priorityFilter);
    if (search.trim()) params.set("q", search.trim());

    const res = await fetch(`/api/service-jobs?${params.toString()}`);
    if (!res.ok) {
      toast.error("Failed to load service jobs");
      setLoading(false);
      return;
    }
    const { jobs: data } = await res.json();
    setJobs(data ?? []);
    setLoading(false);
  }, [supabase, statusFilter, priorityFilter, search]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  const stats = {
    total: jobs.length,
    scheduled: jobs.filter((j: any) => j.status === "scheduled").length,
    in_progress: jobs.filter((j: any) => j.status === "in_progress").length,
    completed: jobs.filter((j: any) => j.status === "completed").length,
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 flex items-center gap-2">
            <CalendarClock className="w-6 h-6 text-blue-600" />
            Service Planning
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Schedule and manage service jobs for your customers
          </p>
        </div>
        <Link href="/dashboard/service-planning/new">
          <Button className="gap-2">
            <Plus className="w-4 h-4" />
            New Service Job
          </Button>
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Total Jobs", value: stats.total, color: "text-slate-700" },
          { label: "Scheduled", value: stats.scheduled, color: "text-blue-600" },
          { label: "In Progress", value: stats.in_progress, color: "text-amber-600" },
          { label: "Completed", value: stats.completed, color: "text-green-600" },
        ].map(({ label, value, color }) => (
          <div key={label} className="bg-white rounded-xl border border-slate-100 p-4">
            <div className="text-xs text-slate-500">{label}</div>
            <div className={`text-2xl font-bold mt-1 ${color}`}>{value}</div>
          </div>
        ))}
      </div>

      {/* Tabs + Filters */}
      <div className="flex flex-col md:flex-row gap-3 items-start md:items-center justify-between">
        <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
          <button
            onClick={() => setTab("list")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
              tab === "list" ? "bg-white shadow-sm text-slate-900" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <List className="w-4 h-4" /> List
          </button>
          <button
            onClick={() => setTab("calendar")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
              tab === "calendar" ? "bg-white shadow-sm text-slate-900" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <CalendarIcon className="w-4 h-4" /> Calendar
          </button>
        </div>

        <div className="flex gap-2 flex-wrap">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              placeholder="Search jobs..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 w-48"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-36">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="scheduled">Scheduled</SelectItem>
              <SelectItem value="in_progress">In Progress</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
          <Select value={priorityFilter} onValueChange={setPriorityFilter}>
            <SelectTrigger className="w-36">
              <SelectValue placeholder="Priority" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Priority</SelectItem>
              <SelectItem value="low">Low</SelectItem>
              <SelectItem value="normal">Normal</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="urgent">Urgent</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Content */}
      {tab === "list" ? (
        loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
          </div>
        ) : jobs.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-xl border border-slate-100">
            <CalendarClock className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-500">No service jobs found</p>
            <Link href="/dashboard/service-planning/new">
              <Button variant="outline" size="sm" className="mt-3 gap-1">
                <Plus className="w-4 h-4" /> Create First Job
              </Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-2">
            {jobs.map((job: any) => (
              <Link key={job.id} href={`/dashboard/service-planning/${job.id}`}>
                <div className="bg-white rounded-xl border border-slate-100 p-4 hover:shadow-md hover:border-slate-200 transition-all cursor-pointer">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-slate-900 text-sm truncate">{job.title}</span>
                        <Badge className={`text-[10px] ${STATUS_COLOR[job.status] ?? ""}`}>
                          {job.status?.replace("_", " ")}
                        </Badge>
                        <Badge variant="outline" className={`text-[10px] ${PRIORITY_COLOR[job.priority] ?? ""}`}>
                          {job.priority}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
                        {job.contacts?.name && (
                          <span className="flex items-center gap-1">
                            <Users className="w-3 h-3" />
                            {job.contacts.name}
                          </span>
                        )}
                        {job.scheduled_date && (
                          <span className="flex items-center gap-1">
                            <CalendarIcon className="w-3 h-3" />
                            {format(new Date(job.scheduled_date), "dd MMM yyyy")}
                            {job.scheduled_start && ` ${job.scheduled_start.slice(0, 5)}`}
                            {job.scheduled_end && ` – ${job.scheduled_end.slice(0, 5)}`}
                          </span>
                        )}
                        {job.service_address && (
                          <span className="flex items-center gap-1 truncate max-w-[200px]">
                            <MapPin className="w-3 h-3" />
                            {job.service_address}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex -space-x-1 shrink-0">
                      {(job.service_assignments ?? []).slice(0, 3).map((a: any) => (
                        <div
                          key={a.id}
                          className="w-7 h-7 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-[10px] font-bold border-2 border-white"
                          title={a.employees?.name}
                        >
                          {a.employees?.name?.[0] ?? "?"}
                        </div>
                      ))}
                      {(job.service_assignments?.length ?? 0) > 3 && (
                        <div className="w-7 h-7 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center text-[10px] font-bold border-2 border-white">
                          +{job.service_assignments.length - 3}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )
      ) : (
        calendarSlot ?? (
          <div className="text-center py-20 bg-white rounded-xl border border-slate-100">
            <CalendarIcon className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-500">Calendar loading...</p>
          </div>
        )
      )}
    </div>
  );
}
