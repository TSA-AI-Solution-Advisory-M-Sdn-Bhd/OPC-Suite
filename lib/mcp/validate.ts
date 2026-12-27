/**
 * Argument validation for MCP tool calls.
 *
 * `inputSchema` used to be advisory: nothing checked the arguments a client
 * sent, so a model that ignored an `enum` (or invented a field name) reached
 * the REST layer and got back a raw Postgres error — "Cannot transition from
 * draft to submitted", "Could not find the 'x' column" — with no hint about
 * what the tool would have accepted.
 *
 * This validates the declared, top-level properties before the call is built:
 *   - required arguments are present (honouring the compatibility aliases
 *     declared by `argAliases`, so `create_note({ body })` still satisfies a
 *     schema whose required field is `content`)
 *   - values match the declared `type`, coercing the string forms models
 *     commonly emit ("5" → 5, "true" → true)
 *   - values declared with an `enum` are members of it, case-insensitively
 *
 * Deliberately *not* strict about undeclared keys: several tools accept alias
 * arguments that are absent from `properties` on purpose, and rejecting
 * unknown keys would break them. Array element shapes are also left alone —
 * `build` normalises those (e.g. `qty` → `quantity`).
 */
import type { McpToolDef } from "./registry";

export interface ValidationResult {
  ok: boolean;
  /** Arguments with coerced scalars applied. Only set when `ok`. */
  args?: Record<string, unknown>;
  error?: string;
}

interface PropSchema {
  type?: string;
  enum?: unknown[];
  description?: string;
}

function isPresent(value: unknown): boolean {
  return value !== undefined && value !== null && value !== "";
}

/**
 * Coerce the string encodings models routinely produce into the declared type.
 * Returns `undefined` when the value cannot be represented as that type.
 */
function coerce(value: unknown, type: string | undefined): { value?: unknown; bad?: true } {
  switch (type) {
    case "number":
    case "integer": {
      if (typeof value === "number" && Number.isFinite(value)) return { value };
      if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
        return { value: Number(value) };
      }
      return { bad: true };
    }
    case "boolean": {
      if (typeof value === "boolean") return { value };
      if (typeof value === "string") {
        const v = value.trim().toLowerCase();
        if (v === "true") return { value: true };
        if (v === "false") return { value: false };
      }
      return { bad: true };
    }
    case "array":
      return Array.isArray(value) ? { value } : { bad: true };
    case "object":
      return value && typeof value === "object" && !Array.isArray(value)
        ? { value }
        : { bad: true };
    case "string":
      // Numbers and booleans stringify unambiguously; objects do not.
      if (typeof value === "string") return { value };
      if (typeof value === "number" || typeof value === "boolean") {
        return { value: String(value) };
      }
      return { bad: true };
    default:
      // No declared type — accept as-is.
      return { value };
  }
}

export function validateToolArgs(
  tool: McpToolDef,
  rawArgs: Record<string, unknown>
): ValidationResult {
  const args = { ...rawArgs };
  const properties = (tool.inputSchema.properties ?? {}) as Record<string, PropSchema>;
  const aliases = tool.argAliases ?? {};

  // ── required ────────────────────────────────────────────────
  const missing: string[] = [];
  for (const field of tool.inputSchema.required ?? []) {
    if (isPresent(args[field])) continue;
    const accepted = aliases[field] ?? [];
    if (accepted.some((alt) => isPresent(args[alt]))) continue;
    missing.push(
      accepted.length > 0 ? `${field} (or ${accepted.join(" / ")})` : field
    );
  }
  if (missing.length > 0) {
    return {
      ok: false,
      error: `${tool.name} is missing required argument${
        missing.length > 1 ? "s" : ""
      }: ${missing.join(", ")}.`,
    };
  }

  // ── declared types and enums ────────────────────────────────
  for (const [key, schema] of Object.entries(properties)) {
    const value = args[key];
    if (value === undefined || value === null) continue;

    const coerced = coerce(value, schema.type);
    if (coerced.bad) {
      return {
        ok: false,
        error: `${tool.name}: argument "${key}" must be ${
          schema.type === "array" || schema.type === "object" || schema.type === "integer"
            ? "an"
            : "a"
        } ${schema.type}, received ${Array.isArray(value) ? "array" : typeof value}.`,
      };
    }
    args[key] = coerced.value;

    if (Array.isArray(schema.enum) && schema.enum.length > 0) {
      const allowed = schema.enum.map(String);
      const actual = String(args[key]);
      if (!allowed.includes(actual)) {
        // Accept a differently-cased match rather than failing on it.
        const ci = allowed.find((a) => a.toLowerCase() === actual.toLowerCase());
        if (ci) {
          args[key] = ci;
        } else {
          return {
            ok: false,
            error: `${tool.name}: "${actual}" is not a valid value for "${key}". Accepted values: ${allowed.join(
              ", "
            )}.`,
          };
        }
      }
    }
  }

  return { ok: true, args };
}
