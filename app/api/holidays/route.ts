/**
 * GET /api/holidays?country=MY&year=2026&state=KL
 *
 * Returns the public holidays for the given country (+ optional state/region)
 * in a single year. Pure read-only — no DB writes, no rate-limits beyond
 * Next.js defaults. Cached aggressively because the data is static for each
 * (country, year) tuple.
 */
import { NextRequest, NextResponse } from "next/server";
import { getHolidays } from "@/lib/holidays";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(req: NextRequest) {
  const { user } = await getAuthUser();
  if (!user) return unauthorized();

  const params = req.nextUrl.searchParams;
  const countryRaw = (params.get("country") || "").trim().toUpperCase();
  const yearRaw = params.get("year");
  const state = params.get("state") || undefined;
  const region = params.get("region") || undefined;

  if (!countryRaw || countryRaw.length !== 2) {
    return NextResponse.json(
      { error: "country must be ISO-3166 alpha-2 (e.g. MY, US, DE)" },
      { status: 400 }
    );
  }

  const year = yearRaw ? parseInt(yearRaw, 10) : new Date().getUTCFullYear();
  if (!Number.isFinite(year) || year < 1900 || year > 2100) {
    return NextResponse.json({ error: "year must be 1900–2100" }, { status: 400 });
  }

  const holidays = getHolidays(countryRaw, year, state, region);

  return NextResponse.json(
    { country: countryRaw, year, state, region, holidays },
    { headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" } }
  );
}
