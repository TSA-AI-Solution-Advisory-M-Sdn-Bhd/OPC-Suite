"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import type { UserCalendar, UserCalendarEvent } from "../types";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  calendars: UserCalendar[];
  /** Pre-fill start (e.g. clicked date on the grid). */
  defaultStart?: Date;
  /** Pre-fill end (e.g. drag-selected range end). */
  defaultEnd?: Date;
  defaultAllDay?: boolean;
  /** When set, the dialog edits this event instead of creating. */
  editing?: UserCalendarEvent | null;
  onSaved: (event: UserCalendarEvent) => void;
}

/** Format a Date as `yyyy-MM-ddTHH:mm` for <input type=datetime-local>. */
function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Format a Date as `yyyy-MM-dd` for <input type=date>. */
function toDateInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function defaultEndFromStart(start: Date): Date {
  const end = new Date(start);
  end.setHours(end.getHours() + 1);
  return end;
}

export function EventFormDialog({
  open,
  onOpenChange,
  calendars,
  defaultStart,
  defaultEnd,
  defaultAllDay,
  editing,
  onSaved,
}: Props) {
  const [calendarId, setCalendarId] = useState<string>("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [allDay, setAllDay] = useState(false);
  const [startStr, setStartStr] = useState("");
  const [endStr, setEndStr] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;

    const defaultCal =
      calendars.find((c) => c.is_default)?.id ?? calendars[0]?.id ?? "";

    if (editing) {
      const s = new Date(editing.start_at);
      const e = editing.end_at ? new Date(editing.end_at) : null;
      setCalendarId(editing.calendar_id);
      setTitle(editing.title);
      setDescription(editing.description ?? "");
      setLocation(editing.location ?? "");
      setAllDay(editing.all_day);
      setStartStr(editing.all_day ? toDateInput(s) : toLocalInput(s));
      setEndStr(e ? (editing.all_day ? toDateInput(e) : toLocalInput(e)) : "");
    } else {
      const start = defaultStart ?? new Date();
      const end = defaultEnd ?? defaultEndFromStart(start);
      setCalendarId(defaultCal);
      setTitle("");
      setDescription("");
      setLocation("");
      setAllDay(!!defaultAllDay);
      setStartStr(defaultAllDay ? toDateInput(start) : toLocalInput(start));
      setEndStr(defaultAllDay ? toDateInput(end) : toLocalInput(end));
    }
  }, [open, editing, defaultStart, defaultEnd, defaultAllDay, calendars]);

  // When switching between all-day and timed, reformat the existing values
  // so the inputs render the right type without losing the day.
  useEffect(() => {
    if (!startStr) return;
    const s = new Date(startStr);
    if (Number.isNaN(s.getTime())) return;
    setStartStr(allDay ? toDateInput(s) : toLocalInput(s));
    if (endStr) {
      const e = new Date(endStr);
      if (!Number.isNaN(e.getTime())) {
        setEndStr(allDay ? toDateInput(e) : toLocalInput(e));
      }
    }
    // intentionally only depends on `allDay`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allDay]);

  async function handleSave() {
    if (!title.trim()) {
      toast.error("Title is required");
      return;
    }
    if (!startStr) {
      toast.error("Start time is required");
      return;
    }
    const start = new Date(startStr);
    const end = endStr ? new Date(endStr) : null;
    if (Number.isNaN(start.getTime())) {
      toast.error("Invalid start date");
      return;
    }
    if (end && Number.isNaN(end.getTime())) {
      toast.error("Invalid end date");
      return;
    }
    if (end && end < start) {
      toast.error("End must be after start");
      return;
    }

    setSaving(true);
    try {
      const body = {
        calendar_id: calendarId || undefined,
        title: title.trim(),
        description: description.trim() || null,
        location: location.trim() || null,
        start_at: start.toISOString(),
        end_at: end ? end.toISOString() : null,
        all_day: allDay,
      };

      const url = editing
        ? `/api/calendars/events/${editing.id}`
        : "/api/calendars/events";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error ?? "Failed to save event");
        return;
      }
      const data: UserCalendarEvent = await res.json();
      onSaved(data);
      onOpenChange(false);
      toast.success(editing ? "Event updated" : "Event created");
    } finally {
      setSaving(false);
    }
  }

  const hasCalendars = calendars.length > 0;

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? "Edit event" : "New event"}
      desktopWidth="max-w-lg"
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSave} disabled={saving || !hasCalendars}>
            {saving ? "Saving…" : editing ? "Save" : "Create"}
          </Button>
        </>
      }
    >
      {!hasCalendars ? (
        <p className="text-sm text-slate-500">
          You need to add a calendar first. Close this dialog and click
          <span className="font-medium"> + Add calendar</span> in the sidebar.
        </p>
      ) : (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="evt-title">Title</Label>
            <Input
              id="evt-title"
              placeholder="Add title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              autoFocus
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700 select-none">
            <input
              type="checkbox"
              checked={allDay}
              onChange={(e) => setAllDay(e.target.checked)}
              className="h-4 w-4"
            />
            All day
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="evt-start">Starts</Label>
              <Input
                id="evt-start"
                type={allDay ? "date" : "datetime-local"}
                value={startStr}
                onChange={(e) => setStartStr(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="evt-end">Ends</Label>
              <Input
                id="evt-end"
                type={allDay ? "date" : "datetime-local"}
                value={endStr}
                onChange={(e) => setEndStr(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="evt-cal">Calendar</Label>
            <select
              id="evt-cal"
              value={calendarId}
              onChange={(e) => setCalendarId(e.target.value)}
              className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
            >
              {calendars.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="evt-loc">Location</Label>
            <Input
              id="evt-loc"
              placeholder="Add location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="evt-desc">Description</Label>
            <Textarea
              id="evt-desc"
              placeholder="Add description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
          </div>
        </div>
      )}
    </ResponsiveDialog>
  );
}
