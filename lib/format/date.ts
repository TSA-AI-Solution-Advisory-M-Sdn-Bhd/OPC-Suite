/**
 * Locale-aware date / time formatting.
 *
 * Returns user-localised strings without pulling in heavy date libraries.
 * If you need calendar arithmetic, use `date-fns` directly — this module is
 * only for *display*.
 *
 * Examples (input: 2026-05-22T03:15:00Z):
 *
 *   formatDate(d, { locale: "en-US" })  → "5/22/2026"
 *   formatDate(d, { locale: "en-GB" })  → "22/05/2026"
 *   formatDate(d, { locale: "ja-JP" })  → "2026/05/22"
 *   formatDate(d, { locale: "de-DE" })  → "22.05.2026"
 *
 * Timezone defaults to user's system TZ; pass `timezone: "Asia/Kuala_Lumpur"`
 * to force a specific IANA zone (e.g. when displaying timestamps for the
 * customer's region rather than the user's).
 */

type DateInput = Date | string | number | null | undefined;

interface DateFormatOptions {
  locale?: string;
  /** IANA timezone (e.g. "America/New_York"). Defaults to runtime TZ. */
  timezone?: string;
  /** Output style: short = "5/22/26", medium = "May 22, 2026", long = "May 22, 2026", full = "Friday, May 22, 2026" */
  dateStyle?: "full" | "long" | "medium" | "short";
  timeStyle?: "full" | "long" | "medium" | "short";
}

function toDate(input: DateInput): Date | null {
  if (input == null) return null;
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? null : input;
  const d = new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Format a date (no time). */
export function formatDate(input: DateInput, opts: DateFormatOptions = {}): string {
  const d = toDate(input);
  if (!d) return "";
  try {
    return new Intl.DateTimeFormat(opts.locale || "en-US", {
      dateStyle: opts.dateStyle ?? "medium",
      timeZone: opts.timezone,
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

/** Format a date + time. */
export function formatDateTime(input: DateInput, opts: DateFormatOptions = {}): string {
  const d = toDate(input);
  if (!d) return "";
  try {
    return new Intl.DateTimeFormat(opts.locale || "en-US", {
      dateStyle: opts.dateStyle ?? "medium",
      timeStyle: opts.timeStyle ?? "short",
      timeZone: opts.timezone,
    }).format(d);
  } catch {
    return d.toISOString().replace("T", " ").slice(0, 16);
  }
}

/**
 * Compute the fiscal year for a date given the user's start month.
 *
 * @param date              Date to classify.
 * @param startMonth        1-12. 1 = calendar year. 4 = Apr–Mar (UK/AU/IN/JP).
 *                          10 = Oct–Sep (US federal).
 * @returns                 The year *containing the START* of that fiscal year.
 *                          e.g. for a UK-style FY (startMonth=4), 2026-02-15 is
 *                          part of FY 2025 (Apr 2025 – Mar 2026).
 */
export function fiscalYearOf(date: Date | string, startMonth: number): number {
  const d = typeof date === "string" ? new Date(date) : date;
  const m = d.getUTCMonth() + 1; // 1-12
  const y = d.getUTCFullYear();
  if (startMonth <= 1) return y;
  return m >= startMonth ? y : y - 1;
}
