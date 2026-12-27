/**
 * Server-side calculation of leave days between two dates.
 *
 * Defaults to a 5-day work week (Mon–Fri) and excludes public holidays for
 * the company's country. Both behaviours can be overridden via options.
 *
 * Why this lives server-side: the frontend used to compute days as
 * `(end - start) / 86400000 + 1`, which (a) silently double-counts weekends
 * (b) was the only place doing the math, so accruals drifted whenever the
 * client clock or timezone shifted. Centralising here means leave balances
 * always match the authoritative server calendar.
 */
import { isPublicHoliday } from "@/lib/holidays";

export interface CountLeaveDaysOptions {
  /**
   * ISO-3166 alpha-2 country code for holiday lookup (e.g. "MY", "DE").
   * Pass `null` to skip holiday exclusion entirely.
   */
  country?: string | null;
  /** Optional state/region code for sub-national holidays. */
  state?: string | null;
  /**
   * Days of the week treated as non-working. Default = [0, 6] (Sun + Sat).
   * Use [5, 6] for a Sun–Thu week (e.g. some Middle Eastern jurisdictions).
   */
  weekendDays?: number[];
  /**
   * If true, weekends are NOT excluded — useful for leave types like
   * "unpaid leave" or "shift coverage" that count every calendar day.
   */
  includeWeekends?: boolean;
  /**
   * If true, public holidays are NOT excluded. Default false.
   */
  includeHolidays?: boolean;
}

/**
 * Count work days between `start` and `end` inclusive.
 *
 * Returns 0 for invalid inputs (NaN, end < start) so callers don't have to
 * defensively check — they should validate dates separately if needed.
 */
export function countLeaveDays(
  start: Date | string,
  end: Date | string,
  options: CountLeaveDaysOptions = {}
): number {
  const s = typeof start === "string" ? new Date(start) : start;
  const e = typeof end === "string" ? new Date(end) : end;
  if (!isFinite(s.getTime()) || !isFinite(e.getTime())) return 0;
  if (e < s) return 0;

  const weekendDays = options.weekendDays ?? [0, 6];
  const excludeWeekends = !options.includeWeekends;
  const excludeHolidays = !options.includeHolidays && !!options.country;

  let count = 0;
  const cursor = new Date(s);
  cursor.setHours(0, 0, 0, 0);
  const endNorm = new Date(e);
  endNorm.setHours(0, 0, 0, 0);

  while (cursor <= endNorm) {
    let counts = true;
    if (excludeWeekends && weekendDays.includes(cursor.getDay())) counts = false;
    if (counts && excludeHolidays && options.country) {
      if (isPublicHoliday(cursor, options.country, options.state ?? undefined)) {
        counts = false;
      }
    }
    if (counts) count++;
    cursor.setDate(cursor.getDate() + 1);
  }

  return count;
}
