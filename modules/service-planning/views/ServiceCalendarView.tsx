"use client";

import { useEffect, useState, useCallback } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

/* eslint-disable @typescript-eslint/no-explicit-any */

const STATUS_EVENT_COLOR: Record<string, string> = {
  draft: "#94a3b8",
  scheduled: "#3b82f6",
  in_progress: "#f59e0b",
  completed: "#22c55e",
  cancelled: "#ef4444",
};

export function ServiceCalendarView() {
  const router = useRouter();
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [initialDate, setInitialDate] = useState<string | undefined>(undefined);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/service-jobs");
    if (!res.ok) {
      toast.error("Failed to load jobs for calendar");
      setLoading(false);
      return;
    }
    const { jobs } = await res.json();
    console.log(`[ServiceCalendar] Loaded ${(jobs ?? []).length} jobs, with scheduled_date: ${(jobs ?? []).filter((j: any) => j.scheduled_date).length}`);

    const mapped = (jobs ?? [])
      .filter((j: any) => j.scheduled_date)
      .map((j: any) => {
        const dateStr = j.scheduled_date;
        let start = dateStr;
        let end = dateStr;

        if (j.scheduled_start) {
          start = `${dateStr}T${j.scheduled_start}`;
        }
        if (j.scheduled_end) {
          end = `${dateStr}T${j.scheduled_end}`;
        } else if (j.scheduled_start) {
          const [h, m] = j.scheduled_start.split(":").map(Number);
          const endH = h + 1;
          end = `${dateStr}T${String(endH).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`;
        }

        const staffNames = (j.service_assignments ?? [])
          .map((a: any) => a.employees?.name)
          .filter(Boolean)
          .join(", ");

        // If end is before or equal to start (inverted times), drop the end
        const safeEnd = new Date(end).getTime() > new Date(start).getTime() ? end : undefined;

        return {
          id: j.id,
          title: `${j.title}${staffNames ? ` (${staffNames})` : ""}`,
          start,
          end: safeEnd,
          backgroundColor: STATUS_EVENT_COLOR[j.status] ?? "#94a3b8",
          borderColor: STATUS_EVENT_COLOR[j.status] ?? "#94a3b8",
          extendedProps: { jobId: j.id },
        };
      });

    if (mapped.length > 0) {
      const upcoming = mapped
        .filter((e: any) => e.start >= new Date().toISOString().split("T")[0])
        .sort((a: any, b: any) => a.start.localeCompare(b.start));
      if (upcoming.length > 0) {
        setInitialDate(upcoming[0].start.split("T")[0]);
      } else {
        const sorted = [...mapped].sort((a: any, b: any) => b.start.localeCompare(a.start));
        setInitialDate(sorted[0].start.split("T")[0]);
      }
    }

    console.log(`[ServiceCalendar] Mapped ${mapped.length} events for calendar`, mapped.map((e: any) => `${e.title}: ${e.start}`));
    setEvents(mapped);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-slate-100 p-4 service-calendar">
      <FullCalendar
        plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
        initialView="dayGridMonth"
        initialDate={initialDate}
        headerToolbar={{
          left: "prev,next today",
          center: "title",
          right: "dayGridMonth,timeGridWeek,timeGridDay",
        }}
        events={events}
        eventClick={(info) => {
          const jobId = info.event.extendedProps?.jobId;
          if (jobId) router.push(`/dashboard/service-planning/${jobId}`);
        }}
        height="auto"
        nowIndicator
        slotMinTime="06:00:00"
        slotMaxTime="22:00:00"
        allDaySlot
        eventDisplay="block"
        dayMaxEvents={3}
      />
    </div>
  );
}
