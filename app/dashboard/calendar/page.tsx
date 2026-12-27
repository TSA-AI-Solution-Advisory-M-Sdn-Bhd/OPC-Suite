import { requireModule } from "@/lib/moduleGuard";
import { UnifiedCalendarView } from "@/modules/calendar/views/UnifiedCalendarView";

export default async function CalendarPage() {
  await requireModule("calendar");
  return <UnifiedCalendarView />;
}
