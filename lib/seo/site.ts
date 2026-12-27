/**
 * Product copy shared by the root layout metadata and the OG image.
 */

export const SITE_URL =
  process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export const BRAND = {
  name: "OPC Suite",
} as const;

export const DEFAULT_TITLE = "OPC Suite — AI-Powered ERP & CRM";

export const DEFAULT_DESCRIPTION =
  "Open-source AI business platform: CRM, inventory, accounting, sales orders, quotations, HR, payroll, tax compliance and more. Bring your own AI key and connect AI assistants via MCP.";
