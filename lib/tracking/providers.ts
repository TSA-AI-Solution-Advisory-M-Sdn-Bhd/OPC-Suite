// ─────────────────────────────────────────────────────────────────────────────
// Shipment Tracking Provider Abstraction
// Supports: AfterShip, TrackingMore, Ship24, 17Track, Custom REST
// ─────────────────────────────────────────────────────────────────────────────

export type TrackingStatus =
  | "pending"
  | "info_received"
  | "in_transit"
  | "out_for_delivery"
  | "delivered"
  | "exception"
  | "expired"
  | "unknown";

export interface TrackingEvent {
  timestamp: string;
  status: string;
  description: string;
  location: string;
}

export interface TrackingResult {
  current_status: TrackingStatus;
  estimated_delivery: string | null;
  tracking_url: string | null;
  events: TrackingEvent[];
}

export interface ProviderCredentials {
  provider: string;
  api_key: string;
  base_url?: string;         // for custom provider
  custom_headers?: string;   // JSON string of extra headers (custom provider)
}

// ─────────────────────────────────────────────────────────────────────────────
// Carrier code normalization
// Maps human-readable carrier names → provider-specific slugs
// ─────────────────────────────────────────────────────────────────────────────

const CARRIER_SLUG_MAP: Record<string, string> = {
  "dhl": "dhl",
  "dhl express": "dhl",
  "fedex": "fedex",
  "ups": "ups",
  "pos malaysia": "pos-malaysia",
  "pos laju": "pos-malaysia",
  "j&t": "jt-express",
  "j&t express": "jt-express",
  "jt express": "jt-express",
  "ninja van": "ninja-van",
  "ninjavan": "ninja-van",
  "gdex": "gdex",
  "citylink": "city-link",
  "city-link": "city-link",
  "city link": "city-link",
  "skynet": "skynet",
  "aramex": "aramex",
  "tnt": "tnt",
  "sf express": "sf-express",
  "best express": "best",
  "shopee express": "shopee-express",
  "lazada express": "lazada",
  "airpak": "airpak",
  "poslaju": "pos-malaysia",
};

export function normalizeCarrierCode(carrier: string): string {
  const key = carrier.toLowerCase().trim();
  return CARRIER_SLUG_MAP[key] ?? key.replace(/\s+/g, "-");
}

// Carrier → direct tracking page URL template
const CARRIER_TRACKING_URLS: Record<string, string> = {
  "dhl":          "https://www.dhl.com/global-en/home/tracking.html?tracking-id={tracking_number}",
  "fedex":        "https://www.fedex.com/fedextrack/?trknbr={tracking_number}",
  "ups":          "https://www.ups.com/track?tracknum={tracking_number}",
  "pos-malaysia": "https://www.pos.com.my/parcel-tracking?trackingNo={tracking_number}",
  "jt-express":   "https://www.jtexpress.my/track?awb={tracking_number}",
  "ninja-van":    "https://www.ninjavan.co/en-my/tracking?id={tracking_number}",
  "gdex":         "https://www.gdexpress.com/tracking?tracking_no={tracking_number}",
  "city-link":    "https://www.citylinkexpress.com/tracking/?tracking-number={tracking_number}",
  "skynet":       "https://www.skynet.com.my/tracking/?tracking_number={tracking_number}",
  "aramex":       "https://www.aramex.com/us/en/track/results?ShipmentNumber={tracking_number}",
};

export function getCarrierTrackingUrl(carrierCode: string, trackingNumber: string): string | null {
  const template = CARRIER_TRACKING_URLS[carrierCode];
  if (!template) return null;
  return template.replace("{tracking_number}", encodeURIComponent(trackingNumber));
}

// ─────────────────────────────────────────────────────────────────────────────
// Status normalization helpers
// ─────────────────────────────────────────────────────────────────────────────

function normalizeStatus(raw: string): TrackingStatus {
  const s = raw.toLowerCase().replace(/[-_\s]+/g, "_");
  if (["pending", "info_received", "in_transit", "out_for_delivery", "delivered", "exception", "expired"].includes(s)) {
    return s as TrackingStatus;
  }
  if (s.includes("transit") || s.includes("shipped") || s.includes("dispatch")) return "in_transit";
  if (s.includes("delivery") || s.includes("out_for")) return "out_for_delivery";
  if (s.includes("delivered") || s.includes("complete")) return "delivered";
  if (s.includes("fail") || s.includes("except") || s.includes("return") || s.includes("undeliver")) return "exception";
  if (s.includes("info") || s.includes("label") || s.includes("created")) return "info_received";
  if (s.includes("expir")) return "expired";
  return "unknown";
}

// ─────────────────────────────────────────────────────────────────────────────
// AfterShip provider
// ─────────────────────────────────────────────────────────────────────────────

async function fetchAfterShip(
  apiKey: string,
  trackingNumber: string,
  carrierCode: string
): Promise<TrackingResult> {
  // Create or get tracking first
  const createRes = await fetch("https://api.aftership.com/v4/trackings", {
    method: "POST",
    headers: {
      "aftership-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      tracking: {
        tracking_number: trackingNumber,
        slug: carrierCode,
      },
    }),
  });

  let tracking: Record<string, unknown> | null = null;

  if (createRes.ok || createRes.status === 422) {
    // 422 = already exists, fetch it
    const getRes = await fetch(
      `https://api.aftership.com/v4/trackings/${carrierCode}/${trackingNumber}`,
      { headers: { "aftership-api-key": apiKey } }
    );
    if (getRes.ok) {
      const json = await getRes.json() as { data?: { tracking?: unknown } };
      tracking = json.data?.tracking as Record<string, unknown> ?? null;
    }
  }

  if (!tracking) {
    return { current_status: "unknown", estimated_delivery: null, tracking_url: null, events: [] };
  }

  const checkpoints = (tracking.checkpoints as Array<Record<string, unknown>>) ?? [];
  const events: TrackingEvent[] = checkpoints.map((cp) => ({
    timestamp: String(cp.checkpoint_time ?? cp.created_at ?? ""),
    status: String(cp.subtag_message ?? cp.tag ?? ""),
    description: String(cp.message ?? ""),
    location: [cp.city, cp.state, cp.country_name].filter(Boolean).join(", "),
  }));

  return {
    current_status: normalizeStatus(String(tracking.tag ?? "unknown")),
    estimated_delivery: (tracking.expected_delivery as string | null) ?? null,
    tracking_url: (tracking.tracking_page_url as string | null)
      ?? getCarrierTrackingUrl(carrierCode, trackingNumber),
    events,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// TrackingMore provider
// ─────────────────────────────────────────────────────────────────────────────

async function fetchTrackingMore(
  apiKey: string,
  trackingNumber: string,
  carrierCode: string
): Promise<TrackingResult> {
  // Create tracking
  await fetch("https://api.trackingmore.com/v3/trackings/create", {
    method: "POST",
    headers: { "Tracking-Api-Key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ tracking_number: trackingNumber, courier_code: carrierCode }),
  });

  // Fetch results
  const res = await fetch(
    `https://api.trackingmore.com/v3/trackings/realtime?tracking_number=${trackingNumber}&courier_code=${carrierCode}`,
    { headers: { "Tracking-Api-Key": apiKey } }
  );

  if (!res.ok) {
    return { current_status: "unknown", estimated_delivery: null, tracking_url: null, events: [] };
  }

  const json = await res.json() as { data?: Array<Record<string, unknown>> };
  const item = json.data?.[0];
  if (!item) {
    return { current_status: "unknown", estimated_delivery: null, tracking_url: null, events: [] };
  }

  const checkpoints = (item.latest_event_info as Array<Record<string, unknown>>) ?? [];
  const events: TrackingEvent[] = checkpoints.map((cp) => ({
    timestamp: String(cp.tracking_detail_time ?? ""),
    status: String(cp.status ?? ""),
    description: String(cp.tracking_detail ?? ""),
    location: String(cp.location ?? ""),
  }));

  return {
    current_status: normalizeStatus(String(item.delivery_status ?? "unknown")),
    estimated_delivery: (item.expected_delivery as string | null) ?? null,
    tracking_url: getCarrierTrackingUrl(carrierCode, trackingNumber),
    events,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Ship24 provider
// ─────────────────────────────────────────────────────────────────────────────

async function fetchShip24(
  apiKey: string,
  trackingNumber: string,
): Promise<TrackingResult> {
  const res = await fetch("https://api.ship24.com/public/v1/tracking/search", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ trackingNumber }),
  });

  if (!res.ok) {
    return { current_status: "unknown", estimated_delivery: null, tracking_url: null, events: [] };
  }

  const json = await res.json() as { data?: { trackings?: Array<Record<string, unknown>> } };
  const tracking = json.data?.trackings?.[0];
  if (!tracking) {
    return { current_status: "unknown", estimated_delivery: null, tracking_url: null, events: [] };
  }

  const shipment = tracking.shipment as Record<string, unknown> | undefined;
  const statusInfo = shipment?.statusInfo as Record<string, unknown> | undefined;
  const events = ((shipment?.events as Array<Record<string, unknown>>) ?? []).map((e) => ({
    timestamp: String(e.occurrenceDatetime ?? e.datetime ?? ""),
    status: String(e.status ?? ""),
    description: String(e.statusDescription ?? e.description ?? ""),
    location: String(e.location ?? ""),
  }));

  return {
    current_status: normalizeStatus(String(statusInfo?.status ?? "unknown")),
    estimated_delivery: (shipment?.estimatedDeliveryDate as string | null) ?? null,
    tracking_url: null,
    events,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 17Track provider
// ─────────────────────────────────────────────────────────────────────────────

async function fetch17Track(
  apiKey: string,
  trackingNumber: string,
  carrierCode: string
): Promise<TrackingResult> {
  // Register tracking
  await fetch("https://api.17track.net/track/v2.2/register", {
    method: "POST",
    headers: { "17token": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify([{ number: trackingNumber, carrier: carrierCode }]),
  });

  // Get track info
  const res = await fetch("https://api.17track.net/track/v2.2/gettrackinfo", {
    method: "POST",
    headers: { "17token": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify([{ number: trackingNumber }]),
  });

  if (!res.ok) {
    return { current_status: "unknown", estimated_delivery: null, tracking_url: null, events: [] };
  }

  const json = await res.json() as { data?: { accepted?: Array<Record<string, unknown>> } };
  const item = json.data?.accepted?.[0];
  if (!item) {
    return { current_status: "unknown", estimated_delivery: null, tracking_url: null, events: [] };
  }

  const track = item.track as Record<string, unknown> | undefined;
  const z0 = (track?.z0 as Record<string, unknown>) ?? {};
  const trackInfo = (track?.z1 as Array<Record<string, unknown>>) ?? [];

  const events: TrackingEvent[] = trackInfo.map((e) => ({
    timestamp: String(e.a ?? ""),
    status: String(e.z ?? ""),
    description: String(e.c ?? ""),
    location: String(e.b ?? ""),
  }));

  return {
    current_status: normalizeStatus(String(z0.c ?? "unknown")),
    estimated_delivery: null,
    tracking_url: `https://t.17track.net/en#nums=${trackingNumber}`,
    events,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Custom REST API provider
// Expects the endpoint to return JSON matching TrackingResult shape (or close to it)
// ─────────────────────────────────────────────────────────────────────────────

async function fetchCustom(
  baseUrl: string,
  apiKey: string,
  customHeaders: string,
  trackingNumber: string,
  carrierCode: string
): Promise<TrackingResult> {
  let extraHeaders: Record<string, string> = {};
  try { extraHeaders = JSON.parse(customHeaders || "{}"); } catch { /* ignore */ }

  const url = `${baseUrl.replace(/\/$/, "")}?tracking_number=${encodeURIComponent(trackingNumber)}&carrier=${encodeURIComponent(carrierCode)}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", ...extraHeaders },
  });

  if (!res.ok) {
    return { current_status: "unknown", estimated_delivery: null, tracking_url: null, events: [] };
  }

  const json = await res.json() as Partial<TrackingResult>;
  return {
    current_status: normalizeStatus(json.current_status ?? "unknown"),
    estimated_delivery: json.estimated_delivery ?? null,
    tracking_url: json.tracking_url ?? null,
    events: (json.events ?? []).map((e) => ({
      timestamp: e.timestamp ?? "",
      status: e.status ?? "",
      description: e.description ?? "",
      location: e.location ?? "",
    })),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Main dispatcher
// ─────────────────────────────────────────────────────────────────────────────

export async function fetchTrackingInfo(
  credentials: ProviderCredentials,
  trackingNumber: string,
  carrierCode: string
): Promise<TrackingResult> {
  const { provider, api_key, base_url, custom_headers } = credentials;

  switch (provider) {
    case "aftership":
      return fetchAfterShip(api_key, trackingNumber, carrierCode);
    case "trackingmore":
      return fetchTrackingMore(api_key, trackingNumber, carrierCode);
    case "ship24":
      return fetchShip24(api_key, trackingNumber);
    case "17track":
      return fetch17Track(api_key, trackingNumber, carrierCode);
    case "custom":
      return fetchCustom(base_url ?? "", api_key, custom_headers ?? "{}", trackingNumber, carrierCode);
    default:
      return { current_status: "unknown", estimated_delivery: null, tracking_url: null, events: [] };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Test connection (just validates the API key returns non-error)
// ─────────────────────────────────────────────────────────────────────────────

export async function testProviderConnection(credentials: ProviderCredentials): Promise<{ ok: boolean; message: string }> {
  try {
    switch (credentials.provider) {
      case "aftership": {
        const res = await fetch("https://api.aftership.com/v4/couriers", {
          headers: { "aftership-api-key": credentials.api_key },
        });
        return res.ok ? { ok: true, message: "Connected to AfterShip" } : { ok: false, message: `AfterShip error: ${res.status}` };
      }
      case "trackingmore": {
        const res = await fetch("https://api.trackingmore.com/v3/couriers/all", {
          headers: { "Tracking-Api-Key": credentials.api_key },
        });
        return res.ok ? { ok: true, message: "Connected to TrackingMore" } : { ok: false, message: `TrackingMore error: ${res.status}` };
      }
      case "ship24": {
        const res = await fetch("https://api.ship24.com/public/v1/ping", {
          headers: { Authorization: `Bearer ${credentials.api_key}` },
        });
        return res.ok ? { ok: true, message: "Connected to Ship24" } : { ok: false, message: `Ship24 error: ${res.status}` };
      }
      case "17track": {
        const res = await fetch("https://api.17track.net/track/v2.2/getsummary", {
          method: "POST",
          headers: { "17token": credentials.api_key, "Content-Type": "application/json" },
          body: JSON.stringify([]),
        });
        return res.ok ? { ok: true, message: "Connected to 17Track" } : { ok: false, message: `17Track error: ${res.status}` };
      }
      case "custom": {
        if (!credentials.base_url) return { ok: false, message: "Base URL is required for custom provider" };
        return { ok: true, message: "Custom endpoint saved — test by adding a tracking number" };
      }
      default:
        return { ok: false, message: "Unknown provider" };
    }
  } catch (e: unknown) {
    return { ok: false, message: e instanceof Error ? e.message : "Connection failed" };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Common carriers reference list (for UI display)
// ─────────────────────────────────────────────────────────────────────────────

export const COMMON_CARRIERS: { name: string; code: string; region: string }[] = [
  { name: "DHL Express",       code: "dhl",            region: "Global" },
  { name: "FedEx",             code: "fedex",          region: "Global" },
  { name: "UPS",               code: "ups",            region: "Global" },
  { name: "Aramex",            code: "aramex",         region: "Global / Middle East" },
  { name: "TNT",               code: "tnt",            region: "Global" },
  { name: "SF Express",        code: "sf-express",     region: "China / Asia" },
  { name: "POS Malaysia",      code: "pos-malaysia",   region: "Malaysia" },
  { name: "J&T Express",       code: "jt-express",     region: "Malaysia / SEA" },
  { name: "Ninja Van",         code: "ninja-van",      region: "Malaysia / SEA" },
  { name: "GDEX",              code: "gdex",           region: "Malaysia" },
  { name: "City-Link Express", code: "city-link",      region: "Malaysia" },
  { name: "SkyNet",            code: "skynet",         region: "Malaysia" },
  { name: "Shopee Express",    code: "shopee-express", region: "SEA" },
  { name: "Best Express",      code: "best",           region: "Malaysia / SEA" },
];
