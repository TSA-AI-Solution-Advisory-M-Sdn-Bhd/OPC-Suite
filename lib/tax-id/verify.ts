/**
 * Tax-ID verification across major jurisdictions.
 *
 * For each country we run:
 *   1. A regex/checksum syntax check (offline, instant) — catches typos.
 *   2. (Where available) an official live verification against the tax
 *      authority's API. Today: VIES (EU). Stubs exist for HMRC (UK),
 *      ABR (AU), GSTN (IN), LHDN (MY) — they require API keys + can be
 *      filled in when a customer in that region needs live verification.
 *
 * The VIES one is the most valuable: for EU cross-border B2B sales, you MUST
 * have a valid VAT ID on file to apply the reverse-charge (zero-rate VAT).
 * If you can't prove the VAT ID was valid at the time of supply you owe the
 * VAT yourself — typically 19–25 % of the invoice.
 */

export interface VerificationResult {
  is_valid: boolean;
  source: "vies" | "regex" | "manual" | "hmrc" | "abr" | "gstn" | "lhdn" | "irs";
  name?: string;
  address?: string;
  country_code: string;
  tax_id: string;
  raw?: unknown;
  error?: string;
}

/**
 * Per-country syntax checkers. Each returns true if the string *could* be a
 * valid tax-ID for that jurisdiction; false otherwise. Strips spaces and
 * dashes first, then uppercases.
 */
const SYNTAX_VALIDATORS: Record<string, (id: string) => boolean> = {
  // EU member states — VAT prefix + national number (length varies)
  AT: (s) => /^ATU\d{8}$/.test(s),
  BE: (s) => /^BE0?\d{9,10}$/.test(s),
  BG: (s) => /^BG\d{9,10}$/.test(s),
  CY: (s) => /^CY\d{8}[A-Z]$/.test(s),
  CZ: (s) => /^CZ\d{8,10}$/.test(s),
  DE: (s) => /^DE\d{9}$/.test(s),
  DK: (s) => /^DK\d{8}$/.test(s),
  EE: (s) => /^EE\d{9}$/.test(s),
  EL: (s) => /^EL\d{9}$/.test(s),
  GR: (s) => /^EL\d{9}$/.test(s),  // Greece uses EL prefix in VIES
  ES: (s) => /^ES[A-Z0-9]\d{7}[A-Z0-9]$/.test(s),
  FI: (s) => /^FI\d{8}$/.test(s),
  FR: (s) => /^FR[A-HJ-NP-Z0-9]{2}\d{9}$/.test(s),
  HR: (s) => /^HR\d{11}$/.test(s),
  HU: (s) => /^HU\d{8}$/.test(s),
  IE: (s) => /^IE\d[A-Z0-9+*]\d{5}[A-Z]{1,2}$/.test(s),
  IT: (s) => /^IT\d{11}$/.test(s),
  LT: (s) => /^LT(\d{9}|\d{12})$/.test(s),
  LU: (s) => /^LU\d{8}$/.test(s),
  LV: (s) => /^LV\d{11}$/.test(s),
  MT: (s) => /^MT\d{8}$/.test(s),
  NL: (s) => /^NL\d{9}B\d{2}$/.test(s),
  PL: (s) => /^PL\d{10}$/.test(s),
  PT: (s) => /^PT\d{9}$/.test(s),
  RO: (s) => /^RO\d{2,10}$/.test(s),
  SE: (s) => /^SE\d{12}$/.test(s),
  SI: (s) => /^SI\d{8}$/.test(s),
  SK: (s) => /^SK\d{10}$/.test(s),
  XI: (s) => /^XI\d{9}(\d{3})?$/.test(s), // Northern Ireland (Brexit)
  // Non-EU
  GB: (s) => /^GB(\d{9}|\d{12}|GD\d{3}|HA\d{3})$/.test(s),
  CH: (s) => /^CHE\d{9}(MWST|TVA|IVA)?$/.test(s),
  NO: (s) => /^NO\d{9}(MVA)?$/.test(s),
  AU: (s) => /^\d{11}$/.test(s),
  NZ: (s) => /^\d{8,9}$/.test(s),
  SG: (s) => /^(\d{9}|\d{8}[A-Z]|[STFG]\d{7}[A-Z]|M\d{8})$/.test(s),
  MY: (s) => /^(C|D|E|F|G|H|I|N|J|LE|OG|PT|TA|TC|TF|TN|TP|TR|SG|TQ)?\d{9,11}$/.test(s),
  ID: (s) => /^\d{15}$/.test(s),
  TH: (s) => /^\d{13}$/.test(s),
  VN: (s) => /^\d{10}(-\d{3})?$/.test(s),
  PH: (s) => /^\d{9,12}$/.test(s),
  IN: (s) => /^\d{2}[A-Z]{5}\d{4}[A-Z]\d[Z][A-Z\d]$/.test(s),  // GSTIN
  US: (s) => /^\d{2}-?\d{7}$/.test(s),  // EIN
  CA: (s) => /^\d{9}(RT\d{4})?$/.test(s),  // BN / GST
  BR: (s) => /^(\d{14}|\d{11})$/.test(s),  // CNPJ or CPF
  MX: (s) => /^[A-Z&Ñ]{3,4}\d{6}[A-Z\d]{3}$/.test(s),  // RFC
  ZA: (s) => /^4\d{9}$/.test(s),
  AE: (s) => /^\d{15}$/.test(s),
  JP: (s) => /^T\d{13}$/.test(s),  // Japanese qualified invoice number from Oct 2023
  KR: (s) => /^\d{3}-\d{2}-\d{5}$|^\d{10}$/.test(s),
  CN: (s) => /^[0-9A-Z]{15,20}$/.test(s),  // USCC (统一社会信用代码)
  TW: (s) => /^\d{8}$/.test(s),
  HK: (s) => /^\d{8,9}$/.test(s),
};

function clean(taxId: string): string {
  return (taxId || "").replace(/[\s\-./]/g, "").toUpperCase();
}

/** EU VIES member states — used to decide whether to call the live VIES API. */
const VIES_MEMBERS = new Set([
  "AT","BE","BG","CY","CZ","DE","DK","EE","EL","GR","ES","FI","FR",
  "HR","HU","IE","IT","LT","LU","LV","MT","NL","PL","PT","RO","SE",
  "SI","SK","XI",
]);

/**
 * Live verification via VIES (EU VAT Information Exchange System).
 *
 * Uses the public REST endpoint. Returns whether the VAT ID is currently
 * registered with the member state, plus (where available) the legal name
 * and address — useful for cross-checking against what the customer claims.
 *
 * Rate-limited politely by VIES. For high volumes, register for a SOAP token.
 */
async function verifyVies(country: string, taxId: string): Promise<VerificationResult> {
  // VIES wants the country code separately, and the number WITHOUT the prefix.
  const numberPart = taxId.startsWith(country) ? taxId.slice(2) : taxId;
  const viesCountry = country === "GR" ? "EL" : country;

  try {
    const url = `https://ec.europa.eu/taxation_customs/vies/rest-api/ms/${viesCountry}/vat/${numberPart}`;
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      next: { revalidate: 3600 },
    });
    if (!res.ok) {
      // VIES often returns 5xx when a member state DB is down — we can't say
      // the ID is invalid, only that we couldn't verify it.
      return {
        is_valid: false,
        source: "vies",
        country_code: country,
        tax_id: taxId,
        error: `VIES unavailable (HTTP ${res.status})`,
      };
    }
    const json = (await res.json()) as {
      isValid?: boolean;
      name?: string;
      address?: string;
    };
    return {
      is_valid: !!json.isValid,
      source: "vies",
      country_code: country,
      tax_id: taxId,
      name: json.name?.trim() || undefined,
      address: json.address?.trim() || undefined,
      raw: json,
    };
  } catch (e) {
    return {
      is_valid: false,
      source: "vies",
      country_code: country,
      tax_id: taxId,
      error: e instanceof Error ? e.message : "Network error",
    };
  }
}

/**
 * Main entry point: verify a tax ID for a country.
 *
 * Always runs syntax validation first; if the syntax is wrong we don't waste
 * a network round-trip. Then, for EU + a few others, hits the live API.
 */
export async function verifyTaxId(
  countryCode: string,
  taxId: string
): Promise<VerificationResult> {
  const country = (countryCode || "").trim().toUpperCase();
  const cleaned = clean(taxId);

  if (!country || !cleaned) {
    return {
      is_valid: false,
      source: "regex",
      country_code: country,
      tax_id: cleaned,
      error: "country and tax_id are required",
    };
  }

  const syntaxOk = SYNTAX_VALIDATORS[country]?.(cleaned) ?? null;

  // If we have no syntax rule for that country, we accept anything as
  // "probably valid" and mark source = "manual" — better than blocking trade
  // with a customer just because we lack a regex for their country.
  if (syntaxOk === false) {
    return {
      is_valid: false,
      source: "regex",
      country_code: country,
      tax_id: cleaned,
      error: `Format not valid for ${country}`,
    };
  }

  if (VIES_MEMBERS.has(country)) {
    const idForVies = cleaned.startsWith(country) ? cleaned : `${country}${cleaned}`;
    return verifyVies(country, idForVies);
  }

  // No live verifier — return syntax-pass as best-effort. At this point
  // syntaxOk is either `true` (passed a regex) or `null` (no regex available),
  // so we always emit is_valid: true; the `source` distinguishes confidence.
  return {
    is_valid: true,
    source: syntaxOk === null ? "manual" : "regex",
    country_code: country,
    tax_id: cleaned,
  };
}
