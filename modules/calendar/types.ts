/**
 * Shared types for the unified calendar view.
 */

export interface UserCalendar {
  id: string;
  name: string;
  color: string;
  is_visible: boolean;
  is_default: boolean;
  created_at: string;
}

export interface UserCalendarEvent {
  id: string;
  calendar_id: string;
  title: string;
  description: string | null;
  location: string | null;
  start_at: string;
  end_at: string | null;
  all_day: boolean;
}

export interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end?: string;
  allDay?: boolean;
  color: string;
  /**
   * Source key. Built-in sources use short literals
   * (e.g. "activity", "meeting"). User-owned calendars use the prefix
   * `user:<calendar_id>` so the UI can drive per-calendar filtering.
   */
  source: string;
  href: string;
}

/** Google-Calendar-inspired color palette for user-created calendars. */
export const CALENDAR_PALETTE: string[] = [
  "#1a73e8", // blue
  "#33b679", // green
  "#f4511e", // orange
  "#f6bf26", // yellow
  "#d50000", // red
  "#8e24aa", // purple
  "#039be5", // teal
  "#7b61ff", // indigo
  "#616161", // graphite
];
