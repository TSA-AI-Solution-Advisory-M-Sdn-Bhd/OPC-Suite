/**
 * Public holidays wrapper around the `date-holidays` library.
 *
 * Used by:
 *   - HRM leave UI (don't deduct leave on holidays)
 *   - Calendar (show holidays as background events)
 *   - Service planning (avoid scheduling jobs on closed days)
 *   - Payroll (overtime rate calculations on public holidays)
 *
 * The package ships with rules for 250+ countries / states / regions and is
 * maintained from the official i18n calendar data. It's MIT-licensed and runs
 * 100 % offline — no API calls needed.
 *
 * If a region's data is missing, we degrade gracefully to an empty array
 * rather than throwing.
 */
import Holidays from "date-holidays";

export interface PublicHoliday {
  date: string;        // YYYY-MM-DD (local to the requested region)
  name: string;        // e.g. "Independence Day"
  type: string;        // "public" | "bank" | "school" | "optional" | "observance"
  country: string;     // ISO-3166 alpha-2
  state?: string;
  region?: string;
}

const hdCache = new Map<string, Holidays>();

function getInstance(country: string, state?: string, region?: string): Holidays | null {
  const key = `${country}|${state || ""}|${region || ""}`;
  const existing = hdCache.get(key);
  if (existing) return existing;
  try {
    let hd: Holidays;
    if (region) {
      hd = new Holidays(country, state ?? "", region);
    } else if (state) {
      hd = new Holidays(country, state);
    } else {
      hd = new Holidays(country);
    }
    hdCache.set(key, hd);
    return hd;
  } catch {
    return null;
  }
}

/**
 * Get all holidays for a given country + year.
 *
 * @param country  ISO-3166 alpha-2 (e.g. "MY", "US", "GB", "DE")
 * @param year     4-digit year (e.g. 2026)
 * @param state    Optional state code (e.g. "CA" for US California)
 * @param region   Optional region code
 */
export function getHolidays(
  country: string,
  year: number,
  state?: string,
  region?: string
): PublicHoliday[] {
  const hd = getInstance((country || "").toUpperCase(), state, region);
  if (!hd) return [];

  type RawHoliday = {
    date: string;
    name?: string;
    type?: string;
    rule?: string;
  };

  const raw = (hd.getHolidays(year) ?? []) as unknown as RawHoliday[];
  return raw.map((h) => ({
    date: h.date.slice(0, 10),
    name: h.name ?? "",
    type: h.type ?? "public",
    country: country.toUpperCase(),
    state,
    region,
  }));
}

/** Returns true if the given date is a public holiday in the region. */
export function isPublicHoliday(
  date: Date | string,
  country: string,
  state?: string,
  region?: string
): boolean {
  const hd = getInstance(country.toUpperCase(), state, region);
  if (!hd) return false;
  const d = typeof date === "string" ? new Date(date) : date;
  const result = hd.isHoliday(d);
  if (!result) return false;
  if (Array.isArray(result)) {
    return result.some((r) => r.type === "public" || r.type === "bank");
  }
  return true;
}

/** List countries with supported holiday data. */
export function getSupportedCountries(): Record<string, string> {
  const hd = new Holidays();
  return hd.getCountries() as Record<string, string>;
}
