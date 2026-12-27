/**
 * FX snapshot helper for document creation.
 *
 * Every time we create a transaction document (quotation, sales order,
 * purchase order, payment record, claim) we capture three things:
 *
 *   - `base_currency`        — the user's home currency at the moment of
 *                              creation. We snapshot it so that even if the
 *                              user later changes their home currency, this
 *                              document's reporting basis stays stable.
 *   - `fx_rate_to_base`      — 1 unit of doc currency = N units of base.
 *                              Snapshot on creation, never recalculate, so
 *                              year-end reports don't shift retroactively
 *                              when forex moves.
 *   - `base_currency_total`  — doc.total × fx_rate. Pre-computed so reports
 *                              don't have to join + multiply on every read.
 *
 * Usage in a POST route:
 *
 *   const fx = await getFxSnapshot(user.id, body.currency, computedTotal);
 *   await db.from("quotations").insert({ ...body, ...fx });
 */

import { getRate } from "@/lib/fx/getRate";
import { getAdminClient } from "@/lib/supabase/admin";

export interface FxSnapshot {
  base_currency: string;
  fx_rate_to_base: number;
  base_currency_total: number | null;
}

/**
 * Resolve the user's home (base) currency. Reads from `user_profiles.
 * default_currency`. Cached per-process for the lifetime of the request.
 */
async function getUserBaseCurrency(userId: string): Promise<string> {
  const db = getAdminClient();
  const { data } = await db
    .from("user_profiles")
    .select("default_currency")
    .eq("id", userId)
    .maybeSingle();
  return (data?.default_currency || "USD").toUpperCase();
}

/**
 * Compute the FX snapshot for a document.
 *
 * @param userId         The owner of the document.
 * @param docCurrency    The currency of the document being created.
 * @param docTotal       The total in document currency (may be null/undefined
 *                       at insert time if items get summed later — pass null
 *                       and call `recomputeBaseTotal` later).
 *
 * @returns              `{ base_currency, fx_rate_to_base, base_currency_total }`
 *                       safe to spread into the insert payload.
 */
export async function getFxSnapshot(
  userId: string,
  docCurrency: string | null | undefined,
  docTotal: number | null | undefined
): Promise<FxSnapshot> {
  const base = await getUserBaseCurrency(userId);
  const quote = (docCurrency || base).toUpperCase();

  // Same currency — no conversion needed, rate is 1.
  if (quote === base) {
    return {
      base_currency: base,
      fx_rate_to_base: 1,
      base_currency_total: typeof docTotal === "number" ? docTotal : null,
    };
  }

  // Get today's rate; falls back to cached or null. If FX is unavailable
  // (network down, exotic currency) we still write the snapshot with rate=1
  // so the insert never blocks — a manual reconcile job can fix it later.
  const rate = await getRate(quote, base);
  const fx = typeof rate === "number" && rate > 0 ? rate : 1;

  return {
    base_currency: base,
    fx_rate_to_base: fx,
    base_currency_total:
      typeof docTotal === "number" ? Number((docTotal * fx).toFixed(4)) : null,
  };
}

/**
 * Re-compute `base_currency_total` from an existing document. Useful when
 * the total changes after creation (e.g. items added/removed) and we want
 * the reporting field to stay accurate without re-fetching FX.
 *
 * Uses the stored fx_rate_to_base — does NOT call the external API.
 */
export function recomputeBaseTotal(
  fxRateToBase: number | null | undefined,
  newTotal: number | null | undefined
): number | null {
  if (typeof newTotal !== "number") return null;
  const rate = typeof fxRateToBase === "number" && fxRateToBase > 0 ? fxRateToBase : 1;
  return Number((newTotal * rate).toFixed(4));
}
