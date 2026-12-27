import { NextRequest, NextResponse } from "next/server";
import { getHolidays } from "@/lib/holidays";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end?: string;
  allDay?: boolean;
  color: string;
  source: string;
  href: string;
}

const SOURCE_COLORS: Record<string, string> = {
  activity: "#3b82f6",
  meeting: "#8b5cf6",
  service_job: "#14b8a6",
  sales_order: "#22c55e",
  purchase_order: "#f97316",
  deal: "#f59e0b",
  leave: "#ef4444",
  shipment: "#0ea5e9",
  project_milestone: "#6366f1",
  holiday: "#dc2626", // Public holidays — deep red, always-on background
};

export async function GET(req: NextRequest) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const url = req.nextUrl;
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");

  if (!from || !to) {
    return NextResponse.json({ error: "from and to query params required" }, { status: 400 });
  }

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("module_settings, company_country_code, country_code")
    .eq("id", user.id)
    .maybeSingle();

  const MODULE_DEFAULTS: Record<string, boolean> = {
    contacts: true, products: true, inventory: true, sales_orders: true, sales_pipeline: true,
    purchases: true, suppliers: true, accounting: true, tax_compliance: true,
    hrm: true, payroll: true,
    return_goods: true, expense_claims: true, documents: true,
    deals: true, activities: true, notes: true, service_planning: true, calendar: true,
    projects: true, quotations: true,
  };
  const userSettings = (profile?.module_settings && typeof profile.module_settings === "object")
    ? profile.module_settings as Record<string, boolean>
    : {};
  const ms: Record<string, boolean> = { ...MODULE_DEFAULTS, ...userSettings };
  const isEnabled = (key: string) => ms[key] !== false;

  const events: CalendarEvent[] = [];

  // Supabase query builders implement PromiseLike (not Promise) so we widen
  // the queue type. `Promise.all` happily accepts PromiseLike values.
  const queries: PromiseLike<void>[] = [];

  // User-owned calendars (Google-Calendar-style personal calendars).
  // Visible-only by default — visibility toggle lives on the calendar row,
  // not on the event, so filtering by `is_visible` keeps the query cheap.
  queries.push(
    (async () => {
      const { data: cals } = await supabase
        .from("user_calendars")
        .select("id, name, color, is_visible")
        .eq("user_id", user.id);

      const visibleCals = (cals ?? []).filter((c) => c.is_visible !== false);
      if (visibleCals.length === 0) return;
      const calMap = new Map(visibleCals.map((c) => [c.id, c]));

      const { data: rows } = await supabase
        .from("user_calendar_events")
        .select("id, calendar_id, title, description, start_at, end_at, all_day")
        .eq("user_id", user.id)
        .in("calendar_id", visibleCals.map((c) => c.id))
        .gte("start_at", from)
        .lte("start_at", to);

      (rows ?? []).forEach((e) => {
        const cal = calMap.get(e.calendar_id);
        if (!cal) return;
        events.push({
          id: `uce-${e.id}`,
          title: e.title,
          start: e.start_at,
          end: e.end_at ?? undefined,
          allDay: !!e.all_day,
          color: cal.color || "#1a73e8",
          // Source key is `user:<calendar_id>` so the UI can drive filter
          // toggles per user-calendar without hard-coding any keys.
          source: `user:${e.calendar_id}`,
          href: `/dashboard/calendar?event=${e.id}`,
        });
      });
    })()
  );

  if (isEnabled("activities")) {
    queries.push(
      supabase
        .from("activities")
        .select("id, title, type, scheduled_at, completed_at")
        .eq("user_id", user.id)
        .gte("scheduled_at", from)
        .lte("scheduled_at", to)
        .then(({ data }) => {
          (data ?? []).forEach((a) => {
            if (!a.scheduled_at) return;
            events.push({
              id: `activity-${a.id}`,
              title: `${a.type ? `[${a.type}] ` : ""}${a.title}`,
              start: a.scheduled_at,
              allDay: false,
              color: a.completed_at ? "#94a3b8" : SOURCE_COLORS.activity,
              source: "activity",
              href: "/dashboard/activities",
            });
          });
        })
    );
  }

  queries.push(
    supabase
      .from("meetings")
      .select("id, daily_room_name, started_at, ended_at, status, contacts(name)")
      .eq("user_id", user.id)
      .gte("started_at", from)
      .lte("started_at", to)
      .then(({ data }) => {
        (data ?? []).forEach((m: Record<string, unknown>) => {
          if (!m.started_at) return;
          const contact = m.contacts as { name?: string } | null;
          const label = contact?.name
            ? `Meeting w/ ${contact.name}`
            : (m.daily_room_name as string) || "Meeting";
          events.push({
            id: `meeting-${m.id}`,
            title: label,
            start: m.started_at as string,
            end: (m.ended_at as string) ?? undefined,
            color: m.status === "cancelled" ? "#94a3b8" : SOURCE_COLORS.meeting,
            source: "meeting",
            href: `/dashboard/meetings/${m.id}`,
          });
        });
      })
  );

  if (isEnabled("service_planning")) {
    queries.push(
      supabase
        .from("service_jobs")
        .select("id, title, scheduled_date, scheduled_start, scheduled_end, status")
        .eq("user_id", user.id)
        .gte("scheduled_date", from)
        .lte("scheduled_date", to)
        .then(({ data, error }) => {
          console.log(`[CalendarAPI] service_jobs query: from=${from} to=${to}, rows=${data?.length ?? 0}, error=${error?.message ?? "none"}`);
          if (error) { console.error("[CalendarAPI] service_jobs error:", error); return; }
          (data ?? []).forEach((j) => {
            if (!j.scheduled_date) return;
            const start = j.scheduled_start
              ? `${j.scheduled_date}T${j.scheduled_start}`
              : j.scheduled_date;
            let end = j.scheduled_end
              ? `${j.scheduled_date}T${j.scheduled_end}`
              : undefined;
            // If end is before start (inverted range), drop the end so FullCalendar won't discard the event
            if (end && new Date(end).getTime() <= new Date(start).getTime()) {
              end = undefined;
            }
            events.push({
              id: `sj-${j.id}`,
              title: j.title,
              start,
              end,
              allDay: !j.scheduled_start,
              color: j.status === "completed" ? "#94a3b8" : SOURCE_COLORS.service_job,
              source: "service_job",
              href: `/dashboard/service-planning/${j.id}`,
            });
          });
        })
    );
  }

  if (isEnabled("sales_orders")) {
    queries.push(
      supabase
        .from("sales_orders")
        .select("id, so_number, delivery_date, status")
        .eq("user_id", user.id)
        .not("delivery_date", "is", null)
        .gte("delivery_date", from)
        .lte("delivery_date", to)
        .then(({ data }) => {
          (data ?? []).forEach((so) => {
            if (!so.delivery_date) return;
            events.push({
              id: `so-${so.id}`,
              title: `📦 ${so.so_number} delivery`,
              start: so.delivery_date,
              allDay: true,
              color: so.status === "delivered" ? "#94a3b8" : SOURCE_COLORS.sales_order,
              source: "sales_order",
              href: `/dashboard/sales-orders/${so.id}`,
            });
          });
        })
    );
  }

  if (isEnabled("purchases")) {
    queries.push(
      supabase
        .from("purchase_orders")
        .select("id, po_number, expected_date, status")
        .eq("user_id", user.id)
        .not("expected_date", "is", null)
        .gte("expected_date", from)
        .lte("expected_date", to)
        .then(({ data }) => {
          (data ?? []).forEach((po) => {
            if (!po.expected_date) return;
            events.push({
              id: `po-${po.id}`,
              title: `🚚 ${po.po_number} expected`,
              start: po.expected_date,
              allDay: true,
              color: po.status === "received" ? "#94a3b8" : SOURCE_COLORS.purchase_order,
              source: "purchase_order",
              href: `/dashboard/purchases/${po.id}`,
            });
          });
        })
    );
  }

  if (isEnabled("deals")) {
    queries.push(
      supabase
        .from("deals")
        .select("id, title, expected_close_date, status")
        .eq("user_id", user.id)
        .eq("status", "open")
        .not("expected_close_date", "is", null)
        .gte("expected_close_date", from)
        .lte("expected_close_date", to)
        .then(({ data }) => {
          (data ?? []).forEach((d) => {
            if (!d.expected_close_date) return;
            events.push({
              id: `deal-${d.id}`,
              title: `💰 ${d.title}`,
              start: d.expected_close_date,
              allDay: true,
              color: SOURCE_COLORS.deal,
              source: "deal",
              href: `/dashboard/deals/${d.id}`,
            });
          });
        })
    );
  }

  if (isEnabled("hrm")) {
    queries.push(
      supabase
        .from("leave_requests")
        .select("id, leave_type, start_date, end_date, status, employees(name)")
        .eq("user_id", user.id)
        .eq("status", "approved")
        .lte("start_date", to)
        .gte("end_date", from)
        .then(({ data }) => {
          (data ?? []).forEach((lr: Record<string, unknown>) => {
            const emp = lr.employees as { name?: string } | null;
            const name = emp?.name ?? "Employee";
            events.push({
              id: `leave-${lr.id}`,
              title: `🏖️ ${name} (${lr.leave_type})`,
              start: lr.start_date as string,
              end: lr.end_date as string,
              allDay: true,
              color: SOURCE_COLORS.leave,
              source: "leave",
              href: "/dashboard/hrm",
            });
          });
        })
    );
  }

  queries.push(
    supabase
      .from("shipment_trackings")
      .select("id, tracking_number, carrier, estimated_delivery, current_status, sales_order_id")
      .eq("user_id", user.id)
      .not("estimated_delivery", "is", null)
      .gte("estimated_delivery", from)
      .lte("estimated_delivery", to)
      .then(({ data }) => {
        (data ?? []).forEach((st) => {
          if (!st.estimated_delivery) return;
          events.push({
            id: `ship-${st.id}`,
            title: `✈️ ${st.carrier ?? "Shipment"} ${st.tracking_number ?? ""}`.trim(),
            start: st.estimated_delivery,
            allDay: true,
            color: st.current_status === "delivered" ? "#94a3b8" : SOURCE_COLORS.shipment,
            source: "shipment",
            href: st.sales_order_id
              ? `/dashboard/sales-orders/${st.sales_order_id}`
              : "/dashboard/sales-orders",
          });
        });
      })
  );

  if (isEnabled("projects")) {
    queries.push(
      supabase
        .from("project_milestones")
        .select("id, title, due_date, completed_at, project_id, projects(project_number)")
        .eq("user_id", user.id)
        .not("due_date", "is", null)
        .gte("due_date", from)
        .lte("due_date", to)
        .then(({ data }) => {
          (data ?? []).forEach((m: Record<string, unknown>) => {
            if (!m.due_date) return;
            const proj = m.projects as { project_number?: string } | null;
            events.push({
              id: `pm-${m.id}`,
              title: `◆ ${proj?.project_number ?? "PRJ"}: ${m.title}`,
              start: m.due_date as string,
              allDay: true,
              color: m.completed_at ? "#94a3b8" : SOURCE_COLORS.project_milestone,
              source: "project_milestone",
              href: `/dashboard/projects/${m.project_id}`,
            });
          });
        })
    );
  }

  await Promise.allSettled(queries);

  // Public holidays — computed locally (no DB), pulled from `date-holidays`.
  // We emit them as the user's company country defines them. Solo founders
  // working across borders can switch country in Region settings.
  const country = profile?.company_country_code || profile?.country_code;
  if (country) {
    const fromYear = new Date(from).getUTCFullYear();
    const toYear = new Date(to).getUTCFullYear();
    // Range may cross a year boundary (e.g. Dec 25 – Jan 5 view).
    for (let y = fromYear; y <= toYear; y++) {
      const list = getHolidays(country, y);
      for (const h of list) {
        if (h.type !== "public" && h.type !== "bank") continue;
        if (h.date < from || h.date > to) continue;
        events.push({
          id: `holiday-${country}-${h.date}`,
          title: `🎉 ${h.name}`,
          start: h.date,
          allDay: true,
          color: SOURCE_COLORS.holiday,
          source: "holiday",
          // Holidays don't link anywhere — the href is just a stable marker.
          href: "/dashboard/settings/region",
        });
      }
    }
  }

  const bySource = events.reduce((acc, e) => { acc[e.source] = (acc[e.source] || 0) + 1; return acc; }, {} as Record<string, number>);
  console.log(`[CalendarAPI] Total events: ${events.length}, by source:`, bySource);

  return NextResponse.json({ events });
}
