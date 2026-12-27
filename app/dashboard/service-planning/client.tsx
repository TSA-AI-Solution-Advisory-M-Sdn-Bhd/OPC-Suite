"use client";

import { ServicePlanningView } from "@/modules/service-planning/views/ServicePlanningView";
import { ServiceCalendarView } from "@/modules/service-planning/views/ServiceCalendarView";

export function ServicePlanningPageClient() {
  return (
    <ServicePlanningView
      calendarSlot={<ServiceCalendarView />}
    />
  );
}
