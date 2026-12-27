/**
 * Locale-aware money formatter.
 *
 * Replaces ad-hoc `amount.toFixed(2)` / `toLocaleString()` calls scattered
 * across views so every country's user sees numbers the way they expect:
 *
 *   1234.56 USD in en-US → $1,234.56
 *   1234.56 EUR in de-DE → 1.234,56 €
 *   1234.56 JPY in ja-JP → ¥1,235
 *   1234567 INR in en-IN → ₹12,34,567.00  (lakh grouping)
 *
 * Falls back gracefully if the runtime doesn't recognise the locale.
 */

interface MoneyOptions {
  /** BCP-47 locale tag, e.g. "en-US", "de-DE", "ja-JP", "zh-CN". */
  locale?: string;
  /** ISO-4217 code, e.g. "USD". Required for currency-style output. */
  currency?: string;
  /** "symbol" (default), "code", "name", or "narrowSymbol". */
  display?: "symbol" | "code" | "name" | "narrowSymbol";
  /** Override fraction digits; defaults to currency-appropriate. */
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
  /** Show + sign for positive numbers (handy for variance / P&L). */
  signDisplay?: "auto" | "always" | "exceptZero" | "never";
}

/**
 * Currencies that conventionally have no minor units. We use these to default
 * `minimumFractionDigits` to 0 so `¥1234` instead of `¥1234.00`.
 */
const ZERO_DECIMAL_CURRENCIES = new Set([
  "JPY", "KRW", "VND", "IDR", "CLP", "ISK", "HUF", "TWD", "LAK", "MMK", "KHR",
  "PYG", "RWF", "UGX", "VUV", "XAF", "XOF", "XPF", "BIF", "DJF", "GNF", "KMF",
]);

/** Format an amount with the right symbol, separator, grouping, and decimals. */
export function formatMoney(amount: number | null | undefined, opts: MoneyOptions = {}): string {
  const value = typeof amount === "number" && Number.isFinite(amount) ? amount : 0;
  const locale = opts.locale || "en-US";
  const currency = (opts.currency || "USD").toUpperCase();

  const defaultFractionDigits = ZERO_DECIMAL_CURRENCIES.has(currency) ? 0 : 2;

  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      currencyDisplay: opts.display ?? "symbol",
      minimumFractionDigits: opts.minimumFractionDigits ?? defaultFractionDigits,
      maximumFractionDigits:
        opts.maximumFractionDigits ?? opts.minimumFractionDigits ?? defaultFractionDigits,
      signDisplay: opts.signDisplay,
    }).format(value);
  } catch {
    // Invalid currency code or unsupported locale — fall back to a plain form
    // so we never throw mid-render.
    return `${currency} ${value.toFixed(defaultFractionDigits)}`;
  }
}

/** Format a plain number with locale-aware grouping (no currency). */
export function formatNumber(
  value: number | null | undefined,
  opts: { locale?: string; minimumFractionDigits?: number; maximumFractionDigits?: number } = {}
): string {
  const v = typeof value === "number" && Number.isFinite(value) ? value : 0;
  const locale = opts.locale || "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      minimumFractionDigits: opts.minimumFractionDigits,
      maximumFractionDigits: opts.maximumFractionDigits,
    }).format(v);
  } catch {
    return v.toString();
  }
}
