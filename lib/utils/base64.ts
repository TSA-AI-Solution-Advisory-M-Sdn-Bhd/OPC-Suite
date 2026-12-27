/**
 * Estimates the decoded byte size of a base64 string.
 *
 * Accepts either a raw base64 payload (e.g. "iVBORw0KGgo...") or a full
 * data URL ("data:image/jpeg;base64,..."). For data URLs the prefix is
 * stripped before measuring.
 *
 * The formula is 4 base64 chars → 3 bytes, with each "=" padding char
 * representing 1 fewer byte.
 */
export function getBase64SizeBytes(base64: string): number {
  if (!base64) return 0;
  const data = base64.includes(",") ? base64.split(",")[1] ?? "" : base64;
  const padding = (data.match(/=+$/)?.[0] ?? "").length;
  return Math.max(0, Math.floor((data.length * 3) / 4) - padding);
}

/**
 * Maximum raw image size we accept for inline base64 uploads to OCR routes.
 *
 * Vercel Functions enforce a 4.5 MB request body limit. Encoded as base64 +
 * wrapped in JSON, 4 MB of raw image bytes occupies ~5.3 MB of body, which
 * exceeds that ceiling. We cap clients at 3 MB so the JSON envelope still
 * fits comfortably under the platform limit and the user gets a clear 413
 * message instead of an opaque edge failure.
 */
export const MAX_BASE64_IMAGE_BYTES = 3 * 1024 * 1024;
