/**
 * FX rate service
 * ─────────────────
 * Single source of truth for currency conversion across the app.
 *
 * Strategy:
 *   1. Check the `fx_rates` cache table for an exact (base, quote, as_of) row.
 *   2. If miss, fetch from Frankfurter API (free, ECB-sourced, no API key).
 *      Falls back to exchangerate.host on network failure.
 *   3. Persist the result in `fx_rates` so subsequent calls are instant.
 *
 * Why Frankfurter / ECB:
 *   - Free, no key, generous CORS.
 *   - Daily rates published by the European Central Bank — official, auditable.
 *   - Covers 30+ major currencies (USD, EUR, GBP, JPY, CNY, INR, BRL, MXN, ...).
 *
 * For currencies outside ECB coverage (LAK, KHR, MMK, GHS, ...) we fall back to
 * exchangerate.host which broadcasts forex aggregates. For production users
 * needing high-volume conversions, plug in OpenExchangeRates / XE / Wise APIs
 * later — the public interface here stays the same.
 *
 * NEVER call this in hot loops without batching — use `getRatesForBase()`
 * which fetches all currencies in one round-trip and caches them together.
 */
import { getAdminClient } from "@/lib/supabase/admin";

const FRANKFURTER_BASE = "https://api.frankfurter.app";
const EXCHANGERATE_HOST_BASE = "https://api.exchangerate.host";

/** Stale-after this many milliseconds — re-fetch live rates if cache is older. */
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function normalize(code: string): string {
  return (code ?? "").toUpperCase().trim();
}

/**
 * Get the rate for converting 1 unit of `base` into `quote`.
 *
 * @param base   ISO-4217 currency code (e.g. "USD")
 * @param quote  ISO-4217 currency code (e.g. "MYR")
 * @param asOf   YYYY-MM-DD. Defaults to today's UTC date. Use a past date for
 *               historical conversions (closing rates, year-end reports).
 * @returns      rate where `amount_in_base * rate = amount_in_quote`,
 *               or `null` if the rate cannot be obtained.
 */
export async function getRate(
  base: string,
  quote: string,
  asOf: string = todayUtc()
): Promise<number | null> {
  const b = normalize(base);
  const q = normalize(quote);
  if (!b || !q) return null;
  if (b === q) return 1;

  const db = getAdminClient();

  // 1. Cache lookup
  const { data: cached } = await db
    .from("fx_rates")
    .select("rate, fetched_at")
    .eq("base", b)
    .eq("quote", q)
    .eq("as_of", asOf)
    .maybeSingle();

  if (cached) {
    const ageMs = Date.now() - new Date(cached.fetched_at).getTime();
    // Past-dated rates never go stale; today's may be re-fetched after STALE_AFTER_MS
    if (asOf !== todayUtc() || ageMs < STALE_AFTER_MS) {
      return Number(cached.rate);
    }
  }

  // 2. Fetch live
  const fresh = await fetchLiveRate(b, q, asOf);
  if (fresh == null) {
    return cached ? Number(cached.rate) : null;
  }

  // 3. Persist
  await db.from("fx_rates").upsert(
    {
      base: b,
      quote: q,
      as_of: asOf,
      rate: fresh.rate,
      source: fresh.source,
      fetched_at: new Date().toISOString(),
    },
    { onConflict: "base,quote,as_of" }
  );

  return fresh.rate;
}

/**
 * Batch helper — fetch rates from `base` into every quote in a single call.
 * Heavily preferred over many `getRate` calls for reports / dashboards.
 */
export async function getRatesForBase(
  base: string,
  quotes: string[],
  asOf: string = todayUtc()
): Promise<Record<string, number>> {
  const b = normalize(base);
  const wanted = Array.from(new Set(quotes.map(normalize).filter((q) => q && q !== b)));
  const out: Record<string, number> = { [b]: 1 };
  if (wanted.length === 0) return out;

  const db = getAdminClient();
  const { data: cached } = await db
    .from("fx_rates")
    .select("quote, rate, fetched_at")
    .eq("base", b)
    .eq("as_of", asOf)
    .in("quote", wanted);

  const cacheMap = new Map(
    (cached ?? []).map((r) => [r.quote, { rate: Number(r.rate), fetched_at: r.fetched_at }])
  );

  const stale: string[] = [];
  for (const q of wanted) {
    const hit = cacheMap.get(q);
    if (!hit) {
      stale.push(q);
      continue;
    }
    const ageMs = Date.now() - new Date(hit.fetched_at).getTime();
    if (asOf === todayUtc() && ageMs >= STALE_AFTER_MS) {
      stale.push(q);
    } else {
      out[q] = hit.rate;
    }
  }

  if (stale.length === 0) return out;

  const fresh = await fetchLiveBatch(b, stale, asOf);
  const rows = Object.entries(fresh).map(([quote, rate]) => ({
    base: b,
    quote,
    as_of: asOf,
    rate,
    source: "frankfurter",
    fetched_at: new Date().toISOString(),
  }));

  if (rows.length > 0) {
    await db.from("fx_rates").upsert(rows, { onConflict: "base,quote,as_of" });
  }

  return { ...out, ...fresh };
}

/**
 * Convert an amount from one currency to another, using the cached/live rate
 * for `asOf`. Returns null if rate unavailable.
 */
export async function convert(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  asOf?: string
): Promise<number | null> {
  if (!Number.isFinite(amount)) return null;
  const rate = await getRate(fromCurrency, toCurrency, asOf);
  if (rate == null) return null;
  return amount * rate;
}

/* ───────────────────── live fetchers (internal) ───────────────────── */

async function fetchLiveRate(
  base: string,
  quote: string,
  asOf: string
): Promise<{ rate: number; source: string } | null> {
  // Frankfurter: /YYYY-MM-DD?from=USD&to=MYR or /latest?from=USD&to=MYR
  const datePath = asOf === todayUtc() ? "latest" : asOf;
  try {
    const url = `${FRANKFURTER_BASE}/${datePath}?from=${base}&to=${quote}`;
    const res = await fetch(url, { next: { revalidate: 3600 } });
    if (res.ok) {
      const json = (await res.json()) as { rates?: Record<string, number> };
      const rate = json.rates?.[quote];
      if (typeof rate === "number" && rate > 0) {
        return { rate, source: "frankfurter" };
      }
    }
  } catch {
    /* fall through to backup */
  }

  // Fallback: exchangerate.host (covers fringe currencies Frankfurter misses)
  try {
    const url = `${EXCHANGERATE_HOST_BASE}/${asOf === todayUtc() ? "live" : "historical"}?source=${base}&currencies=${quote}${asOf !== todayUtc() ? `&date=${asOf}` : ""}`;
    const res = await fetch(url, { next: { revalidate: 3600 } });
    if (res.ok) {
      const json = (await res.json()) as { quotes?: Record<string, number> };
      const key = `${base}${quote}`;
      const rate = json.quotes?.[key];
      if (typeof rate === "number" && rate > 0) {
        return { rate, source: "exchangerate.host" };
      }
    }
  } catch {
    /* give up */
  }

  return null;
}

async function fetchLiveBatch(
  base: string,
  quotes: string[],
  asOf: string
): Promise<Record<string, number>> {
  const datePath = asOf === todayUtc() ? "latest" : asOf;
  try {
    const url = `${FRANKFURTER_BASE}/${datePath}?from=${base}&to=${quotes.join(",")}`;
    const res = await fetch(url, { next: { revalidate: 3600 } });
    if (res.ok) {
      const json = (await res.json()) as { rates?: Record<string, number> };
      if (json.rates) {
        const cleaned: Record<string, number> = {};
        for (const [k, v] of Object.entries(json.rates)) {
          if (typeof v === "number" && v > 0) cleaned[k] = v;
        }
        return cleaned;
      }
    }
  } catch {
    /* fall through */
  }

  // Per-currency fallback when batch fails
  const out: Record<string, number> = {};
  await Promise.all(
    quotes.map(async (q) => {
      const r = await fetchLiveRate(base, q, asOf);
      if (r) out[q] = r.rate;
    })
  );
  return out;
}
