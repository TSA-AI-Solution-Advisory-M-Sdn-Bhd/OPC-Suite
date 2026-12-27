import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "opc-business-suite",
    name: "OPC Suite — AI-Powered ERP & CRM",
    short_name: "OPC Suite",
    description:
      "All-in-one AI business platform with 28+ modules: CRM, inventory, accounting, sales, HR, payroll and tax. BYOK AI from 13 providers plus an MCP server. From USD 8/month with a 7-day free trial.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#0f172a",
    theme_color: "#0f172a",
    orientation: "any",
    categories: ["business", "productivity", "finance"],
    lang: "en",
    dir: "ltr",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    screenshots: [
      {
        src: "/og-image.png",
        sizes: "1200x630",
        type: "image/png",
      },
    ],
    shortcuts: [
      { name: "Dashboard", short_name: "Home", url: "/dashboard" },
      { name: "Calendar", short_name: "Calendar", url: "/dashboard/calendar" },
      { name: "Contacts", short_name: "CRM", url: "/dashboard/contacts" },
      { name: "Sales Orders", short_name: "Sales", url: "/dashboard/sales-orders" },
      { name: "Inventory", short_name: "Stock", url: "/dashboard/inventory" },
      { name: "Documents", short_name: "Docs", url: "/dashboard/documents" },
      { name: "Accounting", short_name: "Finance", url: "/dashboard/accounting" },
    ],
    related_applications: [],
    prefer_related_applications: false,
  };
}
