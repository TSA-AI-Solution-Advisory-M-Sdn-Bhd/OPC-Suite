"use client";

import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import listPlugin from "@fullcalendar/list";
import type {
  DatesSetArg,
  EventClickArg,
  DateSelectArg,
  EventDropArg,
  EventInput,
} from "@fullcalendar/core";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { MiniCalendar } from "../components/MiniCalendar";
import { EventPopover, type EventPopoverData } from "../components/EventPopover";
import { CalendarFormDialog } from "../components/CalendarFormDialog";
import { EventFormDialog } from "../components/EventFormDialog";
import type {
  CalendarEvent,
  UserCalendar,
  UserCalendarEvent,
} from "../types";

/* eslint-disable @typescript-eslint/no-explicit-any */

const WORKSPACE_SOURCES = [
  { key: "activity",          label: "Activities",       color: "#4285f4" },
  { key: "meeting",           label: "Meetings",         color: "#7b61ff" },
  { key: "service_job",       label: "Service Jobs",     color: "#039be5" },
  { key: "sales_order",       label: "Sales Orders",     color: "#33b679" },
  { key: "purchase_order",    label: "Purchases",        color: "#f4511e" },
  { key: "deal",              label: "Deals",            color: "#f6bf26" },
  { key: "leave",             label: "Leave",            color: "#d50000" },
  { key: "shipment",          label: "Shipments",        color: "#0b8043" },
  { key: "project_milestone", label: "Milestones",       color: "#8e24aa" },
] as const;

export function UnifiedCalendarView() {
  const router = useRouter();
  const calRef = useRef<FullCalendar>(null);
  const isDesktop = useMediaQuery("(min-width: 768px)");

  // ────── Data ───────────────────────────────────────────────────────
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [calendars, setCalendars] = useState<UserCalendar[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const lastRange = useRef<{ from: string; to: string } | null>(null);

  // ────── Filters ────────────────────────────────────────────────────
  const [filters, setFilters] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(WORKSPACE_SOURCES.map((s) => [s.key, true]))
  );

  // ────── UI state ───────────────────────────────────────────────────
  const [popover, setPopover] = useState<EventPopoverData | null>(null);

  const [calFormOpen, setCalFormOpen] = useState(false);
  const [editingCalendar, setEditingCalendar] = useState<UserCalendar | null>(null);

  const [eventFormOpen, setEventFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<UserCalendarEvent | null>(null);
  const [defaultStart, setDefaultStart] = useState<Date | undefined>(undefined);
  const [defaultEnd, setDefaultEnd] = useState<Date | undefined>(undefined);
  const [defaultAllDay, setDefaultAllDay] = useState<boolean>(false);

  // ────── Calendars (user-owned) ─────────────────────────────────────
  const fetchCalendars = useCallback(async () => {
    const res = await fetch("/api/calendars");
    if (!res.ok) return;
    const json = await res.json();
    setCalendars(json.calendars ?? []);
  }, []);

  useEffect(() => { fetchCalendars(); }, [fetchCalendars]);

  // ────── Events ─────────────────────────────────────────────────────
  const fetchEvents = useCallback(async (from: string, to: string) => {
    lastRange.current = { from, to };
    setLoading(true);
    try {
      const res = await fetch(`/api/calendar/events?from=${from}&to=${to}`);
      if (!res.ok) {
        toast.error("Failed to load calendar events");
        return;
      }
      const json = await res.json();
      setEvents((json.events ?? []) as CalendarEvent[]);
    } catch {
      toast.error("Failed to load calendar events");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleDatesSet = useCallback(
    (arg: DatesSetArg) => {
      const from = arg.start.toISOString().split("T")[0];
      const to = arg.end.toISOString().split("T")[0];
      if (lastRange.current?.from === from && lastRange.current?.to === to) return;
      fetchEvents(from, to);
    },
    [fetchEvents]
  );

  /** Refresh after a mutation (create/update/delete). */
  const refresh = useCallback(() => {
    if (lastRange.current) {
      fetchEvents(lastRange.current.from, lastRange.current.to);
    }
  }, [fetchEvents]);

  // ────── Mini-calendar / view sync ──────────────────────────────────
  const handleMiniDateSelect = useCallback((d: Date) => {
    setSelectedDate(d);
    calRef.current?.getApi().gotoDate(d);
  }, []);

  const goToday = () => {
    const now = new Date();
    setSelectedDate(now);
    calRef.current?.getApi().today();
  };

  // Auto-switch FullCalendar view when crossing the desktop breakpoint
  useEffect(() => {
    const api = calRef.current?.getApi();
    if (!api) return;
    const target = isDesktop ? "dayGridMonth" : "listWeek";
    if (api.view.type !== target) api.changeView(target);
  }, [isDesktop]);

  // ────── Filters helper ─────────────────────────────────────────────
  const toggleWorkspaceFilter = (key: string) => {
    setFilters((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  async function toggleCalendarVisibility(cal: UserCalendar) {
    const next = !cal.is_visible;
    setCalendars((prev) =>
      prev.map((c) => (c.id === cal.id ? { ...c, is_visible: next } : c))
    );
    const res = await fetch(`/api/calendars/${cal.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_visible: next }),
    });
    if (!res.ok) {
      toast.error("Failed to update calendar");
      setCalendars((prev) =>
        prev.map((c) => (c.id === cal.id ? { ...c, is_visible: !next } : c))
      );
      return;
    }
    refresh();
  }

  async function handleDeleteCalendar(cal: UserCalendar) {
    if (cal.is_default) {
      toast.error("Promote another calendar to default before deleting this one");
      return;
    }
    if (!window.confirm(`Delete calendar "${cal.name}"? All its events will be removed.`)) return;
    const res = await fetch(`/api/calendars/${cal.id}`, { method: "DELETE" });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error ?? "Failed to delete calendar");
      return;
    }
    setCalendars((prev) => prev.filter((c) => c.id !== cal.id));
    refresh();
    toast.success("Calendar deleted");
  }

  // ────── Event interactions ─────────────────────────────────────────
  const handleEventClick = useCallback(
    async (arg: EventClickArg) => {
      arg.jsEvent.preventDefault();
      const source = (arg.event.extendedProps as any)?.source as string | undefined;
      const isUserEvent = !!source?.startsWith("user:");

      let sourceLabel = "Event";
      let sourceColor = arg.event.backgroundColor || "#94a3b8";
      let description: string | null = null;
      let location: string | null = null;
      let isEditable = false;
      let onEdit: (() => void) | undefined;
      let onDelete: (() => void) | undefined;

      if (isUserEvent) {
        // Look up the parent calendar for the source label / color.
        const calId = source!.slice("user:".length);
        const cal = calendars.find((c) => c.id === calId);
        sourceLabel = cal?.name ?? "My Calendar";
        sourceColor = cal?.color ?? sourceColor;

        // Fetch full record so we can edit description/location too.
        const dbId = arg.event.id.startsWith("uce-")
          ? arg.event.id.slice("uce-".length)
          : arg.event.id;

        isEditable = true;
        onEdit = () => {
          setEditingEvent({
            id: dbId,
            calendar_id: calId,
            title: arg.event.title,
            description: null,
            location: null,
            start_at: arg.event.start?.toISOString() ?? new Date().toISOString(),
            end_at: arg.event.end?.toISOString() ?? null,
            all_day: arg.event.allDay,
          });
          setEventFormOpen(true);
          setPopover(null);
        };
        onDelete = async () => {
          if (!window.confirm("Delete this event?")) return;
          const res = await fetch(`/api/calendars/events/${dbId}`, { method: "DELETE" });
          if (!res.ok) {
            toast.error("Failed to delete event");
            return;
          }
          toast.success("Event deleted");
          setPopover(null);
          refresh();
        };
      } else {
        const ws = WORKSPACE_SOURCES.find((s) => s.key === source);
        sourceLabel = ws?.label ?? "Event";
        sourceColor = ws?.color ?? sourceColor;
      }

      setPopover({
        anchorRect: (arg.el as HTMLElement).getBoundingClientRect(),
        title: arg.event.title,
        sourceLabel,
        sourceColor,
        start: arg.event.start,
        end: arg.event.end,
        allDay: arg.event.allDay,
        description,
        location,
        href: isUserEvent ? undefined : ((arg.event.extendedProps as any)?.href as string | undefined),
        isEditable,
        onEdit,
        onDelete,
      });
    },
    [calendars, refresh]
  );

  /** "+" on header — open empty new-event dialog. */
  function openNewEvent() {
    if (calendars.length === 0) {
      toast.error("Add a calendar first");
      return;
    }
    setEditingEvent(null);
    setDefaultStart(new Date());
    setDefaultEnd(undefined);
    setDefaultAllDay(false);
    setEventFormOpen(true);
  }

  /** Drag-select range or click empty day → quick-create. */
  const handleDateSelect = useCallback(
    (arg: DateSelectArg) => {
      if (calendars.length === 0) return;
      setEditingEvent(null);
      setDefaultStart(arg.start);
      setDefaultEnd(arg.end);
      setDefaultAllDay(arg.allDay);
      setEventFormOpen(true);
      arg.view.calendar.unselect();
    },
    [calendars.length]
  );

  /** Drag-drop user events to reschedule. */
  const handleEventDrop = useCallback(async (arg: EventDropArg) => {
    const source = (arg.event.extendedProps as any)?.source as string | undefined;
    if (!source?.startsWith("user:")) {
      arg.revert();
      return;
    }
    const dbId = arg.event.id.startsWith("uce-")
      ? arg.event.id.slice("uce-".length)
      : arg.event.id;

    const res = await fetch(`/api/calendars/events/${dbId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        start_at: arg.event.start?.toISOString(),
        end_at: arg.event.end?.toISOString() ?? null,
      }),
    });
    if (!res.ok) {
      toast.error("Failed to reschedule event");
      arg.revert();
      return;
    }
    refresh();
  }, [refresh]);

  // ────── Build FullCalendar event input ─────────────────────────────
  const filteredEvents: EventInput[] = useMemo(() => {
    const userCalById = new Map(calendars.map((c) => [c.id, c]));
    return events
      .filter((e) => {
        if (e.source.startsWith("user:")) {
          const id = e.source.slice("user:".length);
          const cal = userCalById.get(id);
          return cal?.is_visible !== false;
        }
        return filters[e.source] !== false;
      })
      .map((e) => {
        const safeEnd =
          e.end && new Date(e.end).getTime() > new Date(e.start).getTime() ? e.end : undefined;
        return {
          id: e.id,
          title: e.title,
          start: e.start,
          end: safeEnd,
          allDay: e.allDay,
          backgroundColor: e.color,
          borderColor: e.color,
          textColor: "#fff",
          editable: e.source.startsWith("user:"),
          extendedProps: { href: e.href, source: e.source },
        };
      });
  }, [events, filters, calendars]);

  // ────── Layout ─────────────────────────────────────────────────────
  // (Note: legacy 1500 ms initial fetch removed — FullCalendar's
  // datesSet event fires synchronously after mount and feeds the range
  // straight to `fetchEvents`. The router import is unused here but
  // kept for future "navigate on event click" patterns.)
  void router;

  return (
    <div className="space-y-4">
      {/* Header bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <CalendarDays className="w-5 h-5 sm:w-6 sm:h-6 text-blue-600 shrink-0" />
          <h1 className="text-lg sm:text-xl font-semibold text-slate-900 truncate">Calendar</h1>
          {loading && <Loader2 className="w-4 h-4 animate-spin text-slate-400 shrink-0" />}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={goToday} className="text-xs">Today</Button>
          <Button size="sm" onClick={openNewEvent} className="text-xs">
            <Plus className="w-3.5 h-3.5 mr-1" /> Create
          </Button>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-4 lg:gap-5">
        {/* ────── Sidebar (desktop only) ─────────────────────────── */}
        <div className="hidden lg:block w-60 flex-shrink-0 space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 p-3">
            <MiniCalendar selectedDate={selectedDate} onDateSelect={handleMiniDateSelect} />
          </div>

          {/* User-owned calendars */}
          <div className="bg-white rounded-xl border border-slate-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">My Calendars</h3>
              <button
                onClick={() => { setEditingCalendar(null); setCalFormOpen(true); }}
                className="text-blue-600 hover:bg-blue-50 rounded p-0.5"
                aria-label="Add calendar"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-0.5">
              {calendars.length === 0 && (
                <p className="text-xs text-slate-400 py-1">No calendars yet</p>
              )}
              {calendars.map((cal) => {
                const eventCount = events.filter((e) => e.source === `user:${cal.id}`).length;
                return (
                  <div
                    key={cal.id}
                    className="group flex items-center gap-2 py-1 px-1 rounded-lg hover:bg-slate-50"
                  >
                    <button
                      onClick={() => toggleCalendarVisibility(cal)}
                      className="flex items-center gap-2 flex-1 min-w-0 text-left"
                      title={cal.is_visible ? "Hide" : "Show"}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded-sm border-2 flex items-center justify-center transition-all ${
                          cal.is_visible ? "border-transparent" : "border-slate-300"
                        }`}
                        style={{ backgroundColor: cal.is_visible ? cal.color : "transparent" }}
                      >
                        {cal.is_visible && (
                          <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </span>
                      <span className={`flex-1 text-sm truncate ${cal.is_visible ? "text-slate-700" : "text-slate-400"}`}>
                        {cal.name}
                      </span>
                      {eventCount > 0 && (
                        <span className="text-[10px] text-slate-400 tabular-nums">{eventCount}</span>
                      )}
                    </button>
                    <div className="hidden group-hover:flex items-center gap-0.5">
                      <button
                        onClick={() => { setEditingCalendar(cal); setCalFormOpen(true); }}
                        className="p-1 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-700"
                        aria-label="Edit calendar"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      {!cal.is_default && (
                        <button
                          onClick={() => handleDeleteCalendar(cal)}
                          className="p-1 rounded hover:bg-red-50 text-slate-400 hover:text-red-600"
                          aria-label="Delete calendar"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Workspace event filters */}
          <div className="bg-white rounded-xl border border-slate-200 p-3">
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Workspace</h3>
            <div className="space-y-1">
              {WORKSPACE_SOURCES.map((src) => {
                const active = filters[src.key] !== false;
                const count = events.filter((e) => e.source === src.key).length;
                return (
                  <label key={src.key} className="flex items-center gap-2.5 py-1.5 px-1 rounded-lg hover:bg-slate-50 cursor-pointer text-sm">
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => toggleWorkspaceFilter(src.key)}
                      className="sr-only"
                    />
                    <span
                      className={`w-3.5 h-3.5 rounded-sm border-2 flex items-center justify-center transition-all ${
                        active ? "border-transparent" : "border-slate-300"
                      }`}
                      style={{ backgroundColor: active ? src.color : "transparent" }}
                    >
                      {active && (
                        <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </span>
                    <span className={`flex-1 ${active ? "text-slate-700" : "text-slate-400"}`}>{src.label}</span>
                    {count > 0 && <span className="text-[10px] text-slate-400 tabular-nums">{count}</span>}
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        {/* ────── Main grid ──────────────────────────────────────── */}
        <div className="flex-1 min-w-0 bg-white rounded-xl border border-slate-200 p-2 sm:p-3 gcal-main">
          <FullCalendar
            ref={calRef}
            plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin, listPlugin]}
            initialView={isDesktop ? "dayGridMonth" : "listWeek"}
            headerToolbar={
              isDesktop
                ? {
                    left: "prev,next",
                    center: "title",
                    right: "dayGridMonth,timeGridWeek,timeGridDay,listWeek",
                  }
                : {
                    left: "prev",
                    center: "title",
                    right: "next",
                  }
            }
            footerToolbar={
              isDesktop
                ? undefined
                : { center: "listWeek,timeGridDay,dayGridMonth" }
            }
            buttonText={{ month: "Month", week: "Week", day: "Day", list: "Schedule" }}
            events={filteredEvents}
            datesSet={handleDatesSet}
            eventClick={handleEventClick}
            selectable
            select={handleDateSelect}
            editable
            eventDrop={handleEventDrop}
            height="auto"
            nowIndicator
            slotMinTime="06:00:00"
            slotMaxTime="23:00:00"
            allDaySlot
            eventDisplay="block"
            dayMaxEvents={isDesktop ? 3 : 2}
            weekNumbers={false}
            fixedWeekCount={false}
            eventTimeFormat={{ hour: "numeric", minute: "2-digit", meridiem: "short" }}
            slotLabelFormat={{ hour: "numeric", minute: "2-digit", meridiem: "short" }}
            handleWindowResize
          />
        </div>
      </div>

      {/* Mobile filter chips (workspace sources only — user calendars are
          edited through the dialogs from the "+" buttons in the header). */}
      <div className="lg:hidden flex flex-wrap gap-1.5">
        {WORKSPACE_SOURCES.map((src) => {
          const active = filters[src.key] !== false;
          return (
            <button
              key={src.key}
              onClick={() => toggleWorkspaceFilter(src.key)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-all ${
                active ? "border-slate-200 bg-white text-slate-700 shadow-sm" : "border-transparent bg-slate-100 text-slate-400"
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: active ? src.color : "#cbd5e1" }} />
              {src.label}
            </button>
          );
        })}
        {calendars.map((cal) => (
          <button
            key={cal.id}
            onClick={() => toggleCalendarVisibility(cal)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-all ${
              cal.is_visible ? "border-slate-200 bg-white text-slate-700 shadow-sm" : "border-transparent bg-slate-100 text-slate-400"
            }`}
          >
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: cal.is_visible ? cal.color : "#cbd5e1" }} />
            {cal.name}
          </button>
        ))}
        <button
          onClick={() => { setEditingCalendar(null); setCalFormOpen(true); }}
          className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border border-dashed border-slate-300 text-slate-500 hover:bg-slate-50"
        >
          <Plus className="w-3 h-3" /> Calendar
        </button>
      </div>

      {/* Popover + dialogs */}
      {popover && <EventPopover data={popover} onClose={() => setPopover(null)} />}

      <CalendarFormDialog
        open={calFormOpen}
        onOpenChange={setCalFormOpen}
        editing={editingCalendar}
        onSaved={(cal) => {
          setCalendars((prev) => {
            const exists = prev.find((c) => c.id === cal.id);
            return exists
              ? prev.map((c) => (c.id === cal.id ? cal : c))
              : [...prev, cal];
          });
          refresh();
        }}
      />

      <EventFormDialog
        open={eventFormOpen}
        onOpenChange={setEventFormOpen}
        calendars={calendars}
        defaultStart={defaultStart}
        defaultEnd={defaultEnd}
        defaultAllDay={defaultAllDay}
        editing={editingEvent}
        onSaved={refresh}
      />
    </div>
  );
}
