/**
 * GET /api/fx/rates?base=USD&quote=MYR&date=2026-05-22
 * GET /api/fx/rates?base=USD&quotes=MYR,EUR,JPY        (batch)
 *
 * Returns FX rates from cache + live (Frankfurter / ECB) fallback.
 * `quote` is single-rate, `quotes` is comma-separated for batch.
 */
import { NextRequest, NextResponse } from "next/server";
import { getRate, getRatesForBase } from "@/lib/fx/getRate";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(req: NextRequest) {
  const { user } = await getAuthUser();
  if (!user) return unauthorized();

  const params = req.nextUrl.searchParams;
  const base = (params.get("base") || "").toUpperCase().trim();
  const quote = (params.get("quote") || "").toUpperCase().trim();
  const quotes = params.get("quotes");
  const date = params.get("date") || undefined;

  if (!base || base.length !== 3) {
    return NextResponse.json(
      { error: "base must be a 3-letter ISO-4217 currency code" },
      { status: 400 }
    );
  }
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json(
      { error: "date must be YYYY-MM-DD" },
      { status: 400 }
    );
  }

  if (quotes) {
    const list = quotes
      .split(",")
      .map((s) => s.toUpperCase().trim())
      .filter((s) => s.length === 3);
    const rates = await getRatesForBase(base, list, date);
    return NextResponse.json({ base, as_of: date ?? null, rates });
  }

  if (!quote || quote.length !== 3) {
    return NextResponse.json(
      { error: "quote must be a 3-letter ISO-4217 currency code" },
      { status: 400 }
    );
  }
  const rate = await getRate(base, quote, date);
  if (rate == null) {
    return NextResponse.json(
      { error: `No FX rate available for ${base}/${quote}` },
      { status: 503 }
    );
  }
  return NextResponse.json({ base, quote, as_of: date ?? null, rate });
}
