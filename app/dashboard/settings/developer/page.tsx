"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Activity,
  ArrowLeft, Copy, Check, ChevronDown, ChevronUp, Code2, Search,
  Key, Plus, Trash2, Loader2, Shield, Sparkles,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import Link from "next/link";
import { AiConnectionsTab } from "./ai-connections";
import { UsageTab } from "./usage";

interface Endpoint {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  path: string;
  description: string;
  requestBody?: string;
  responseSchema?: string;
  curlExample: string;
}

interface ApiGroup {
  module: string;
  color: string;
  endpoints: Endpoint[];
}

const METHOD_COLORS: Record<string, string> = {
  GET: "bg-green-100 text-green-700",
  POST: "bg-blue-100 text-blue-700",
  PATCH: "bg-amber-100 text-amber-700",
  DELETE: "bg-red-100 text-red-700",
};

const BASE = "https://yourdomain.com";
const AUTH_HEADER = `-H "Authorization: Bearer opc_pat_YOUR_PERSONAL_API_TOKEN"`;

const API_GROUPS: ApiGroup[] = [
  // ── Contacts ──────────────────────────────────────────────
  {
    module: "Contacts",
    color: "border-indigo-200",
    endpoints: [
      {
        method: "GET", path: "/api/contacts",
        description: "List all contacts. Filter: ?search=name&status=lead|customer|partner",
        responseSchema: `[{ id, name, email, phone, company, status, tags, created_at }]`,
        curlExample: `curl ${BASE}/api/contacts \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/contacts",
        description: "Create a new contact",
        requestBody: `{ "name": "string*", "email": "string", "phone": "string", "company": "string", "status": "lead|customer|partner" }`,
        responseSchema: `{ id, name, email, phone, company, status, created_at }`,
        curlExample: `curl -X POST ${BASE}/api/contacts \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"name":"John Doe","email":"john@example.com","status":"lead"}'`,
      },
      {
        method: "GET", path: "/api/contacts/{id}",
        description: "Get a single contact with full details",
        responseSchema: `{ id, name, email, phone, company, status, tags, social_handles, notes, deals, activities }`,
        curlExample: `curl ${BASE}/api/contacts/CONTACT_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "PATCH", path: "/api/contacts/{id}",
        description: "Update a contact",
        requestBody: `{ "name": "string", "email": "string", "phone": "string", "status": "string" }`,
        curlExample: `curl -X PATCH ${BASE}/api/contacts/CONTACT_ID \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"status":"inactive"}'`,
      },
      {
        method: "DELETE", path: "/api/contacts/{id}",
        description: "Delete a contact",
        curlExample: `curl -X DELETE ${BASE}/api/contacts/CONTACT_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/contacts/import",
        description: "Bulk import contacts from CSV rows",
        requestBody: `{ "rows": [{ "name": "string", "email": "string", "phone": "string", "company": "string" }] }`,
        responseSchema: `{ "count": number }`,
        curlExample: `curl -X POST ${BASE}/api/contacts/import \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"rows":[{"name":"Jane","email":"jane@example.com"}]}'`,
      },
      {
        method: "POST", path: "/api/contacts/scan-card",
        description: "OCR scan a business card image to extract contact details",
        requestBody: `{ "imageBase64": "string*", "mimeType": "string" }`,
        responseSchema: `{ contact: { name, title, company, email, phone, website, address, whatsapp, wechat, linkedin, notes } }`,
        curlExample: `curl -X POST ${BASE}/api/contacts/scan-card \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"imageBase64":"<base64-string>","mimeType":"image/jpeg"}'`,
      },
    ],
  },

  // ── Products ──────────────────────────────────────────────
  {
    module: "Products",
    color: "border-purple-200",
    endpoints: [
      {
        method: "GET", path: "/api/products",
        description: "List all products. Filter: ?search=name&category=string",
        responseSchema: `[{ id, name, sku, price, currency, category, is_active }]`,
        curlExample: `curl ${BASE}/api/products \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/products",
        description: "Create a new product",
        requestBody: `{ "name": "string*", "sku": "string", "price": number, "currency": "string", "category": "string", "description": "string" }`,
        responseSchema: `{ id, name, sku, price, currency, is_active }`,
        curlExample: `curl -X POST ${BASE}/api/products \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"name":"Widget A","sku":"WA-001","price":99.99}'`,
      },
      {
        method: "GET", path: "/api/products/{id}",
        description: "Get a single product with brochures",
        responseSchema: `{ id, name, sku, price, description, category, brochures, is_active }`,
        curlExample: `curl ${BASE}/api/products/PRODUCT_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "PATCH", path: "/api/products/{id}",
        description: "Update a product",
        requestBody: `{ "name": "string", "price": number, "is_active": boolean }`,
        curlExample: `curl -X PATCH ${BASE}/api/products/PRODUCT_ID \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"price":109.99}'`,
      },
      {
        method: "POST", path: "/api/products/import",
        description: "Bulk import products from CSV rows",
        requestBody: `{ "rows": [{ "name": "string", "sku": "string", "price": "string", "category": "string" }] }`,
        responseSchema: `{ "count": number }`,
        curlExample: `curl -X POST ${BASE}/api/products/import \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"rows":[{"name":"Product X","sku":"PX-001","price":"50"}]}'`,
      },
    ],
  },

  // ── Inventory ─────────────────────────────────────────────
  {
    module: "Inventory",
    color: "border-emerald-200",
    endpoints: [
      {
        method: "GET", path: "/api/inventory",
        description: "List all inventory items. Filter: ?search=sku&low_stock=true",
        responseSchema: `[{ id, name, sku, uom, on_hand_qty, reserved_qty, reorder_point, cost_price, supplier_id }]`,
        curlExample: `curl ${BASE}/api/inventory \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/inventory",
        description: "Create a new inventory item",
        requestBody: `{ "name": "string*", "sku": "string*", "uom": "string", "on_hand_qty": number, "reorder_point": number, "cost_price": number }`,
        curlExample: `curl -X POST ${BASE}/api/inventory \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"name":"Part A","sku":"PA-001","uom":"pcs","on_hand_qty":100}'`,
      },
      {
        method: "PATCH", path: "/api/inventory/{id}",
        description: "Update an inventory item",
        requestBody: `{ "name": "string", "reorder_point": number, "cost_price": number }`,
        curlExample: `curl -X PATCH ${BASE}/api/inventory/ITEM_ID \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"reorder_point":25}'`,
      },
      {
        method: "POST", path: "/api/inventory/{id}/adjust",
        description: "Adjust stock level for an item",
        requestBody: `{ "type": "in|out|adjust", "qty": number, "notes": "string" }`,
        responseSchema: `{ id, on_hand_qty, reserved_qty }`,
        curlExample: `curl -X POST ${BASE}/api/inventory/ITEM_ID/adjust \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"type":"in","qty":50,"notes":"Received from supplier"}'`,
      },
      {
        method: "GET", path: "/api/inventory/movements",
        description: "List inventory movements with filters. ?item_id=UUID&type=in|out",
        responseSchema: `[{ id, inventory_item_id, type, qty, reference_type, reference_id, notes, created_at }]`,
        curlExample: `curl "${BASE}/api/inventory/movements?type=in" \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/inventory/import",
        description: "Bulk import inventory items",
        requestBody: `{ "rows": [{ "name": "string", "sku": "string", "uom": "string", "on_hand": "number" }] }`,
        responseSchema: `{ "count": number }`,
        curlExample: `curl -X POST ${BASE}/api/inventory/import \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"rows":[{"name":"Component A","sku":"CA-001","uom":"pcs","on_hand":"100"}]}'`,
      },
      {
        method: "GET", path: "/api/inventory/stock-counts",
        description: "List stock count sessions",
        responseSchema: `[{ id, count_date, status, notes, items_counted }]`,
        curlExample: `curl ${BASE}/api/inventory/stock-counts \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── Sales Orders ──────────────────────────────────────────
  {
    module: "Sales Orders",
    color: "border-indigo-200",
    endpoints: [
      {
        method: "GET", path: "/api/sales-orders",
        description: "List all sales orders. Filter: ?status=draft|confirmed|shipped|delivered&search=so_number",
        responseSchema: `[{ id, so_number, status, order_date, total, currency, contacts, sales_order_items }]`,
        curlExample: `curl ${BASE}/api/sales-orders \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/sales-orders",
        description: "Create a new sales order",
        requestBody: `{ "contact_id": "uuid", "currency": "string", "order_date": "YYYY-MM-DD", "notes": "string" }`,
        responseSchema: `{ id, so_number, status, total }`,
        curlExample: `curl -X POST ${BASE}/api/sales-orders \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"contact_id":"CONTACT_UUID","currency":"MYR"}'`,
      },
      {
        method: "POST", path: "/api/sales-orders/{id}/items",
        description: "Add a line item to a sales order",
        requestBody: `{ "product_id": "uuid", "inventory_item_id": "uuid", "description": "string*", "qty": number*, "unit_price": number* }`,
        curlExample: `curl -X POST ${BASE}/api/sales-orders/ORDER_ID/items \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"description":"Widget A","qty":2,"unit_price":99.99}'`,
      },
      {
        method: "POST", path: "/api/sales-orders/{id}/transition",
        description: "Transition order status (triggers automation chain)",
        requestBody: `{ "to_status": "confirmed|processing|shipped|delivered|cancelled" }`,
        responseSchema: `{ id, status, automation_flags }`,
        curlExample: `curl -X POST ${BASE}/api/sales-orders/ORDER_ID/transition \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"to_status":"confirmed"}'`,
      },
      {
        method: "POST", path: "/api/sales-orders/{id}/payment-slip",
        description: "Upload a payment slip image for an order",
        requestBody: `FormData: file* (binary)`,
        curlExample: `curl -X POST ${BASE}/api/sales-orders/ORDER_ID/payment-slip \\\n  ${AUTH_HEADER} \\\n  -F "file=@payment-slip.jpg"`,
      },
      {
        method: "GET", path: "/api/sales-orders/{id}",
        description: "Get a single sales order with line items and contact",
        responseSchema: `{ id, so_number, status, contact_id, currency, total, items, contacts }`,
        curlExample: `curl ${BASE}/api/sales-orders/ORDER_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "PATCH", path: "/api/sales-orders/{id}",
        description: "Update header fields (contact, dates, currency, notes, stage_id, priority).",
        requestBody: `{ "contact_id": "uuid", "delivery_date": "YYYY-MM-DD", "stage_id": "uuid", "priority": "low|normal|high|urgent", "notes": "string" }`,
        curlExample: `curl -X PATCH ${BASE}/api/sales-orders/ORDER_ID \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"priority":"high"}'`,
      },
      {
        method: "DELETE", path: "/api/sales-orders/{id}",
        description: "Delete a sales order (only draft/cancelled allowed)",
        curlExample: `curl -X DELETE ${BASE}/api/sales-orders/ORDER_ID \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── Purchases ─────────────────────────────────────────────
  {
    module: "Purchases",
    color: "border-orange-200",
    endpoints: [
      {
        method: "GET", path: "/api/purchases",
        description: "List all purchase orders. Filter: ?status=draft|sent|received&supplier_id=UUID",
        responseSchema: `[{ id, po_number, status, order_date, total, currency, suppliers }]`,
        curlExample: `curl ${BASE}/api/purchases \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/purchases",
        description: "Create a new purchase order",
        requestBody: `{ "supplier_id": "uuid*", "po_number": "string", "expected_date": "YYYY-MM-DD" }`,
        responseSchema: `{ id, po_number, status }`,
        curlExample: `curl -X POST ${BASE}/api/purchases \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"supplier_id":"SUPPLIER_UUID","po_number":"PO-001"}'`,
      },
      {
        method: "POST", path: "/api/purchases/{id}/items",
        description: "Add a line item to a purchase order",
        requestBody: `{ "inventory_item_id": "uuid", "description": "string*", "qty": number*, "unit_price": number* }`,
        curlExample: `curl -X POST ${BASE}/api/purchases/PO_ID/items \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"description":"Raw Material","qty":100,"unit_price":5}'`,
      },
      {
        method: "POST", path: "/api/purchases/{id}/receive",
        description: "Mark a PO as received — triggers inventory intake",
        requestBody: `{ "received_date": "YYYY-MM-DD", "notes": "string" }`,
        curlExample: `curl -X POST ${BASE}/api/purchases/PO_ID/receive \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"received_date":"2026-03-07"}'`,
      },
      {
        method: "GET", path: "/api/purchases/{id}",
        description: "Get a single purchase order with line items and supplier",
        responseSchema: `{ id, po_number, status, supplier_id, currency, total, items, suppliers }`,
        curlExample: `curl ${BASE}/api/purchases/PO_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "PATCH", path: "/api/purchases/{id}",
        description: "Update header fields of a purchase order",
        requestBody: `{ "supplier_id": "uuid", "expected_date": "YYYY-MM-DD", "notes": "string", "currency": "string" }`,
        curlExample: `curl -X PATCH ${BASE}/api/purchases/PO_ID \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"expected_date":"2026-04-15"}'`,
      },
      {
        method: "DELETE", path: "/api/purchases/{id}",
        description: "Delete a purchase order (draft only)",
        curlExample: `curl -X DELETE ${BASE}/api/purchases/PO_ID \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── Suppliers ─────────────────────────────────────────────
  {
    module: "Suppliers",
    color: "border-teal-200",
    endpoints: [
      {
        method: "GET", path: "/api/suppliers",
        description: "List all suppliers",
        responseSchema: `[{ id, name, code, email, phone, currency, payment_terms, is_active }]`,
        curlExample: `curl ${BASE}/api/suppliers \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/suppliers",
        description: "Create a new supplier",
        requestBody: `{ "name": "string*", "code": "string", "email": "string", "currency": "string", "payment_terms": "string" }`,
        curlExample: `curl -X POST ${BASE}/api/suppliers \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"name":"Acme Co","currency":"USD","payment_terms":"Net 30"}'`,
      },
      {
        method: "GET", path: "/api/suppliers/{id}/products",
        description: "List products supplied by a specific supplier",
        responseSchema: `[{ id, product_id, products: { name, sku } }]`,
        curlExample: `curl ${BASE}/api/suppliers/SUPPLIER_ID/products \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/suppliers/import",
        description: "Bulk import suppliers from CSV rows",
        requestBody: `{ "rows": [{ "name": "string", "code": "string", "email": "string", "currency": "string" }] }`,
        responseSchema: `{ "count": number }`,
        curlExample: `curl -X POST ${BASE}/api/suppliers/import \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"rows":[{"name":"Vendor A","currency":"USD"}]}'`,
      },
    ],
  },

  // ── Quotations ────────────────────────────────────────────
  {
    module: "Quotations",
    color: "border-fuchsia-200",
    endpoints: [
      {
        method: "GET", path: "/api/quotations",
        description: "List quotations. Filter: ?status=draft|sent|accepted|rejected|expired&search=string",
        responseSchema: `[{ id, quotation_number, status, contact_id, total, currency, valid_until, contacts }]`,
        curlExample: `curl ${BASE}/api/quotations \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/quotations",
        description: "Create a new quotation",
        requestBody: `{ "contact_id": "uuid*", "currency": "string", "valid_until": "YYYY-MM-DD", "notes": "string", "items": [{ "description": "string*", "qty": number*, "unit_price": number* }] }`,
        curlExample: `curl -X POST ${BASE}/api/quotations \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"contact_id":"CONTACT_UUID","items":[{"description":"Service A","qty":1,"unit_price":500}]}'`,
      },
      {
        method: "POST", path: "/api/quotations/{id}/status",
        description: "Update quotation status",
        requestBody: `{ "status": "sent|accepted|rejected|expired|cancelled" }`,
        curlExample: `curl -X POST ${BASE}/api/quotations/QUOTE_ID/status \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"status":"sent"}'`,
      },
      {
        method: "POST", path: "/api/quotations/{id}/convert",
        description: "Convert an accepted quotation to a sales order",
        responseSchema: `{ sales_order: { id, so_number } }`,
        curlExample: `curl -X POST ${BASE}/api/quotations/QUOTE_ID/convert \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/quotations/{id}/preview",
        description: "Generate PDF preview of the quotation",
        responseSchema: `application/pdf (binary)`,
        curlExample: `curl ${BASE}/api/quotations/QUOTE_ID/preview \\\n  ${AUTH_HEADER} -o quotation.pdf`,
      },
      {
        method: "GET", path: "/api/quotations/{id}",
        description: "Get a single quotation with line items and contact",
        responseSchema: `{ id, quotation_number, status, contact_id, items, total, currency, valid_until, contacts }`,
        curlExample: `curl ${BASE}/api/quotations/QUOTE_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "PATCH", path: "/api/quotations/{id}",
        description: "Update quotation header and replace its line items",
        requestBody: `{ "contact_id": "uuid", "valid_until": "YYYY-MM-DD", "currency": "string", "notes": "string", "items": [{ "description": "string", "qty": number, "unit_price": number }] }`,
        curlExample: `curl -X PATCH ${BASE}/api/quotations/QUOTE_ID \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"valid_until":"2026-12-31"}'`,
      },
      {
        method: "DELETE", path: "/api/quotations/{id}",
        description: "Delete a quotation (draft only)",
        curlExample: `curl -X DELETE ${BASE}/api/quotations/QUOTE_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/quotations/{id}/send",
        description: "Mark quotation as sent (sets status=sent and stamps sent_at)",
        curlExample: `curl -X POST ${BASE}/api/quotations/QUOTE_ID/send \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── Activities ────────────────────────────────────────────
  {
    module: "Activities",
    color: "border-cyan-200",
    endpoints: [
      {
        method: "GET", path: "/api/activities",
        description: "List activities. Filter: ?type=task|call|meeting&completed=true|false&contact_id=UUID",
        responseSchema: `[{ id, type, title, description, due_date, completed, contact_id, deal_id }]`,
        curlExample: `curl ${BASE}/api/activities \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/activities",
        description: "Create a new activity",
        requestBody: `{ "type": "task|call|meeting*", "title": "string*", "due_date": "YYYY-MM-DD", "contact_id": "uuid", "deal_id": "uuid" }`,
        curlExample: `curl -X POST ${BASE}/api/activities \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"type":"task","title":"Follow up with client","due_date":"2026-03-10"}'`,
      },
      {
        method: "PATCH", path: "/api/activities/{id}",
        description: "Update an activity",
        requestBody: `{ "title": "string", "completed": boolean, "due_date": "YYYY-MM-DD" }`,
        curlExample: `curl -X PATCH ${BASE}/api/activities/ACTIVITY_ID \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"completed":true}'`,
      },
      {
        method: "POST", path: "/api/activities/{id}/complete",
        description: "Mark activity as complete",
        curlExample: `curl -X POST ${BASE}/api/activities/ACTIVITY_ID/complete \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── Notes ─────────────────────────────────────────────────
  {
    module: "Notes",
    color: "border-yellow-200",
    endpoints: [
      {
        method: "GET", path: "/api/notes",
        description: "List all notes. Filter: ?search=keyword&contact_id=UUID",
        responseSchema: `[{ id, title, body, contact_id, deal_id, created_at }]`,
        curlExample: `curl ${BASE}/api/notes \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/notes",
        description: "Create a note",
        requestBody: `{ "title": "string", "body": "string*", "contact_id": "uuid", "deal_id": "uuid" }`,
        curlExample: `curl -X POST ${BASE}/api/notes \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"title":"Meeting Notes","body":"Discussed pricing..."}'`,
      },
      {
        method: "PATCH", path: "/api/notes/{id}",
        description: "Update a note",
        requestBody: `{ "title": "string", "body": "string" }`,
        curlExample: `curl -X PATCH ${BASE}/api/notes/NOTE_ID \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"body":"Updated content"}'`,
      },
      {
        method: "DELETE", path: "/api/notes/{id}",
        description: "Delete a note",
        curlExample: `curl -X DELETE ${BASE}/api/notes/NOTE_ID \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── Deals ─────────────────────────────────────────────────
  {
    module: "Deals",
    color: "border-green-200",
    endpoints: [
      {
        method: "GET", path: "/api/deals",
        description: "List deals across the CRM pipeline. Filter: ?status=open|won|lost|on_hold&stage_id=UUID&contact_id=UUID&search=text",
        responseSchema: `[{ id, title, value, currency, status, stage_id, contact_id, expected_close_date, probability, contacts, pipeline_stages }]`,
        curlExample: `curl "${BASE}/api/deals?status=open" \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/deals",
        description: "Create a new deal. Use stage_id from /api/pipelines to bucket the deal in your kanban board.",
        requestBody: `{ "title": "string*", "value": number, "currency": "string", "status": "open|won|lost|on_hold", "stage_id": "uuid", "contact_id": "uuid", "expected_close_date": "YYYY-MM-DD", "probability": number, "description": "string" }`,
        responseSchema: `{ id, title, value, currency, status, stage_id, contact_id, created_at }`,
        curlExample: `curl -X POST ${BASE}/api/deals \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"title":"Enterprise Deal","value":50000,"contact_id":"CONTACT_UUID","stage_id":"STAGE_UUID"}'`,
      },
      {
        method: "GET", path: "/api/deals/{id}",
        description: "Get a single deal with full details",
        responseSchema: `{ id, title, value, currency, status, stage_id, contact_id, expected_close_date, probability, description, contacts, pipeline_stages }`,
        curlExample: `curl ${BASE}/api/deals/DEAL_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "PATCH", path: "/api/deals/{id}",
        description: "Update a deal — move pipeline stage, change status, adjust value, etc.",
        requestBody: `{ "title": "string", "value": number, "status": "open|won|lost|on_hold", "stage_id": "uuid", "expected_close_date": "YYYY-MM-DD", "probability": number, "description": "string" }`,
        curlExample: `curl -X PATCH ${BASE}/api/deals/DEAL_ID \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"status":"won","probability":100}'`,
      },
      {
        method: "DELETE", path: "/api/deals/{id}",
        description: "Delete a deal",
        curlExample: `curl -X DELETE ${BASE}/api/deals/DEAL_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/pipelines",
        description: "List your pipelines and their stages — useful for resolving stage_id when creating deals",
        responseSchema: `[{ id, name, type, pipeline_stages: [{ id, name, color, order_index }] }]`,
        curlExample: `curl ${BASE}/api/pipelines \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── Accounting ────────────────────────────────────────────
  {
    module: "Accounting",
    color: "border-slate-200",
    endpoints: [
      {
        method: "GET", path: "/api/accounting/accounts",
        description: "List chart of accounts",
        responseSchema: `[{ id, code, name, type, currency, balance }]`,
        curlExample: `curl ${BASE}/api/accounting/accounts \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/accounting/pl",
        description: "Profit & Loss summary. Filter: ?from=YYYY-MM-DD&to=YYYY-MM-DD&project_id=UUID",
        responseSchema: `{ revenue: number, expenses: number, net_profit: number }`,
        curlExample: `curl "${BASE}/api/accounting/pl?from=2026-01-01&to=2026-03-31" \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/accounting/balance-sheet",
        description: "Balance sheet summary. Filter: ?as_of=YYYY-MM-DD",
        responseSchema: `{ assets: number, liabilities: number, equity: number }`,
        curlExample: `curl "${BASE}/api/accounting/balance-sheet?as_of=2026-03-31" \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/accounting/journals",
        description: "List journal entries",
        responseSchema: `[{ id, transaction_date, description, debit_amount, credit_amount, accounts }]`,
        curlExample: `curl ${BASE}/api/accounting/journals \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/accounting/aging",
        description: "AR/AP aging report. Filter: ?type=receivable|payable",
        responseSchema: `[{ contact_name, current, days_30, days_60, days_90, total }]`,
        curlExample: `curl "${BASE}/api/accounting/aging?type=receivable" \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/accounting/payments",
        description: "List payment records",
        responseSchema: `[{ id, type, amount, currency, payment_date, reference, contact_name }]`,
        curlExample: `curl ${BASE}/api/accounting/payments \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/accounting/summary",
        description: "Dashboard summary — revenue, expenses, net, outstanding AR/AP",
        responseSchema: `{ total_revenue, total_expenses, net_profit, ar_outstanding, ap_outstanding }`,
        curlExample: `curl ${BASE}/api/accounting/summary \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── Fixed Assets ──────────────────────────────────────────
  {
    module: "Fixed Assets",
    color: "border-stone-200",
    endpoints: [
      {
        method: "GET", path: "/api/fixed-assets",
        description: "List all fixed assets",
        responseSchema: `[{ id, name, asset_code, category, purchase_date, purchase_cost, current_value, depreciation_method }]`,
        curlExample: `curl ${BASE}/api/fixed-assets \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/fixed-assets",
        description: "Register a new fixed asset",
        requestBody: `{ "name": "string*", "category": "string", "purchase_cost": number*, "purchase_date": "YYYY-MM-DD", "depreciation_method": "straight_line|declining_balance", "useful_life_months": number }`,
        curlExample: `curl -X POST ${BASE}/api/fixed-assets \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"name":"Office Laptop","category":"equipment","purchase_cost":3500,"purchase_date":"2026-01-15","depreciation_method":"straight_line","useful_life_months":36}'`,
      },
      {
        method: "POST", path: "/api/fixed-assets/{id}/depreciate",
        description: "Run depreciation for an asset",
        curlExample: `curl -X POST ${BASE}/api/fixed-assets/ASSET_ID/depreciate \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── Loans & Financing ─────────────────────────────────────
  {
    module: "Loans & Financing",
    color: "border-red-200",
    endpoints: [
      {
        method: "GET", path: "/api/loans",
        description: "List all loans",
        responseSchema: `[{ id, name, lender, principal, interest_rate, start_date, end_date, monthly_payment, balance }]`,
        curlExample: `curl ${BASE}/api/loans \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/loans",
        description: "Create a new loan record",
        requestBody: `{ "name": "string*", "lender": "string", "principal": number*, "interest_rate": number, "start_date": "YYYY-MM-DD", "tenure_months": number }`,
        curlExample: `curl -X POST ${BASE}/api/loans \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"name":"Equipment Financing","principal":50000,"interest_rate":5.5,"tenure_months":36}'`,
      },
      {
        method: "POST", path: "/api/loans/{id}/pay",
        description: "Record a loan repayment",
        requestBody: `{ "amount": number*, "payment_date": "YYYY-MM-DD", "notes": "string" }`,
        curlExample: `curl -X POST ${BASE}/api/loans/LOAN_ID/pay \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"amount":1500,"payment_date":"2026-03-01"}'`,
      },
      {
        method: "GET", path: "/api/loans/{id}",
        description: "Get a single loan with payment history",
        responseSchema: `{ id, name, lender, principal, interest_rate, balance, monthly_payment, payments }`,
        curlExample: `curl ${BASE}/api/loans/LOAN_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "PATCH", path: "/api/loans/{id}",
        description: "Update a loan record",
        requestBody: `{ "name": "string", "lender": "string", "interest_rate": number, "monthly_payment": number, "notes": "string" }`,
        curlExample: `curl -X PATCH ${BASE}/api/loans/LOAN_ID \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"interest_rate":4.5}'`,
      },
      {
        method: "DELETE", path: "/api/loans/{id}",
        description: "Delete a loan record",
        curlExample: `curl -X DELETE ${BASE}/api/loans/LOAN_ID \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── Recurring Expenses ────────────────────────────────────
  {
    module: "Recurring Expenses",
    color: "border-violet-200",
    endpoints: [
      {
        method: "GET", path: "/api/recurring-expenses",
        description: "List recurring expenses. Filter: ?active=true|false&category=string",
        responseSchema: `[{ id, name, amount, currency, frequency, category, next_due_date, is_active }]`,
        curlExample: `curl "${BASE}/api/recurring-expenses?active=true" \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/recurring-expenses",
        description: "Create a recurring expense",
        requestBody: `{ "name": "string*", "amount": number*, "frequency": "weekly|monthly|quarterly|annually", "category": "string", "start_date": "YYYY-MM-DD*" }`,
        curlExample: `curl -X POST ${BASE}/api/recurring-expenses \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"name":"Office Rent","amount":3000,"frequency":"monthly","category":"rent","start_date":"2026-01-01"}'`,
      },
      {
        method: "PATCH", path: "/api/recurring-expenses/{id}",
        description: "Update or pause/resume a recurring expense",
        requestBody: `{ "amount": number, "is_active": boolean, "next_due_date": "YYYY-MM-DD" }`,
        curlExample: `curl -X PATCH ${BASE}/api/recurring-expenses/EXPENSE_ID \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"is_active":false}'`,
      },
      {
        method: "GET", path: "/api/recurring-expenses/{id}",
        description: "Get a single recurring expense",
        responseSchema: `{ id, name, amount, currency, frequency, category, next_due_date, is_active }`,
        curlExample: `curl ${BASE}/api/recurring-expenses/EXPENSE_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "DELETE", path: "/api/recurring-expenses/{id}",
        description: "Delete a recurring expense",
        curlExample: `curl -X DELETE ${BASE}/api/recurring-expenses/EXPENSE_ID \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── Tax Compliance ────────────────────────────────────────
  {
    module: "Tax Compliance",
    color: "border-rose-200",
    endpoints: [
      {
        method: "GET", path: "/api/tax-compliance/invoices",
        description: "List tax invoices. Filter: ?status=string&country_code=MY",
        responseSchema: `[{ id, invoice_number, invoice_date, buyer_name, total, total_tax, currency, govt_status }]`,
        curlExample: `curl ${BASE}/api/tax-compliance/invoices \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/tax-compliance/invoices",
        description: "Create a new tax invoice",
        requestBody: `{ "invoice_number": "string", "buyer_name": "string", "total": number, "tax_rate": number, "currency": "string", "country_code": "string" }`,
        curlExample: `curl -X POST ${BASE}/api/tax-compliance/invoices \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"invoice_number":"INV-001","buyer_name":"ACME","total":1000,"tax_rate":8,"currency":"MYR","country_code":"MY"}'`,
      },
      {
        method: "POST", path: "/api/tax-compliance/invoices/{id}/submit",
        description: "Submit invoice to government e-Invoice portal",
        curlExample: `curl -X POST ${BASE}/api/tax-compliance/invoices/INVOICE_ID/submit \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/tax-compliance/invoices/{id}/cancel",
        description: "Cancel a submitted tax invoice",
        requestBody: `{ "reason": "string*" }`,
        curlExample: `curl -X POST ${BASE}/api/tax-compliance/invoices/INVOICE_ID/cancel \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"reason":"Duplicate invoice"}'`,
      },
      {
        method: "GET", path: "/api/tax-compliance/rates",
        description: "Get tax rates for a country",
        responseSchema: `[{ country_code, tax_type, rate, description }]`,
        curlExample: `curl "${BASE}/api/tax-compliance/rates?country=MY" \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/tax-compliance/returns",
        description: "List tax returns / filing periods",
        responseSchema: `[{ id, period, total_tax, status, filed_at }]`,
        curlExample: `curl ${BASE}/api/tax-compliance/returns \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── HRM ───────────────────────────────────────────────────
  {
    module: "HRM",
    color: "border-teal-200",
    endpoints: [
      {
        method: "GET", path: "/api/hrm/employees",
        description: "List all employees. Filter: ?department_id=UUID&status=active",
        responseSchema: `[{ id, employee_id, name, email, department, position, status, join_date, basic_salary }]`,
        curlExample: `curl ${BASE}/api/hrm/employees \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/hrm/employees",
        description: "Create a new employee",
        requestBody: `{ "name": "string*", "email": "string", "position": "string", "department_id": "uuid", "join_date": "YYYY-MM-DD", "basic_salary": 0 }`,
        curlExample: `curl -X POST ${BASE}/api/hrm/employees \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"name":"Alice","email":"alice@company.com","position":"Developer","join_date":"2026-03-01","basic_salary":6000}'`,
      },
      {
        method: "PATCH", path: "/api/hrm/employees/{id}",
        description: "Update employee details",
        requestBody: `{ "name": "string", "position": "string", "status": "active|inactive|terminated" }`,
        curlExample: `curl -X PATCH ${BASE}/api/hrm/employees/EMP_ID \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"position":"Senior Developer"}'`,
      },
      {
        method: "GET", path: "/api/hrm/employees/{id}/pay-components",
        description: "List an employee's standing allowances and incentives. Filter: ?kind=allowance|incentive&active_only=true",
        responseSchema: `[{ id, kind, label, amount, recurring, effective_from, effective_to, is_active, consumed_by_item_id }]`,
        curlExample: `curl ${BASE}/api/hrm/employees/EMP_ID/pay-components \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/hrm/employees/{id}/pay-components",
        description: "Add an allowance or incentive. Recurring components are paid on every payroll run whose period they cover; one-off components (recurring=false) are paid once, then locked. Amounts are added to gross before statutory deductions.",
        requestBody: `{ "kind": "allowance|incentive", "label": "string*", "amount": number*, "recurring": true, "effective_from": "YYYY-MM-DD", "effective_to": "YYYY-MM-DD", "notes": "string" }`,
        curlExample: `curl -X POST ${BASE}/api/hrm/employees/EMP_ID/pay-components \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"kind":"allowance","label":"Travel allowance","amount":300}'`,
      },
      {
        method: "PATCH", path: "/api/hrm/employees/{id}/pay-components/{componentId}",
        description: "Update an allowance or incentive, or switch it off with is_active=false. A one-off that has already been paid is locked (423).",
        requestBody: `{ "amount": number, "is_active": boolean, "effective_to": "YYYY-MM-DD" }`,
        curlExample: `curl -X PATCH ${BASE}/api/hrm/employees/EMP_ID/pay-components/COMPONENT_ID \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"amount":350}'`,
      },
      {
        method: "DELETE", path: "/api/hrm/employees/{id}/pay-components/{componentId}",
        description: "Delete an allowance or incentive. Refused (423) once a one-off has been paid — delete the payroll run to reverse it instead.",
        curlExample: `curl -X DELETE ${BASE}/api/hrm/employees/EMP_ID/pay-components/COMPONENT_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/hrm/departments",
        description: "List departments. OPC tip — most one-person companies don't need departments at all.",
        responseSchema: `[{ id, name, created_at }]`,
        curlExample: `curl ${BASE}/api/hrm/departments \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/hrm/leave",
        description: "List leave entries. Filter: ?employee_id=UUID&status=approved|cancelled — OPC mode auto-approves on POST so 'pending'/'rejected' rarely appear.",
        responseSchema: `[{ id, employee_id, leave_type, start_date, end_date, status, reason }]`,
        curlExample: `curl "${BASE}/api/hrm/leave?status=approved" \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/hrm/leave",
        description: "Record a leave entry — auto-approved and immediately deducts from leave_balances.",
        requestBody: `{ "employee_id": "uuid*", "leave_type": "annual|sick|unpaid|...", "start_date": "YYYY-MM-DD*", "end_date": "YYYY-MM-DD*", "reason": "string" }`,
        curlExample: `curl -X POST ${BASE}/api/hrm/leave \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"employee_id":"EMP_UUID","leave_type":"annual","start_date":"2026-03-10","end_date":"2026-03-12","reason":"Family vacation"}'`,
      },
      {
        method: "PATCH", path: "/api/hrm/leave/{id}",
        description: "Cancel a leave entry and refund the deducted balance. OPC mode does not support pending/approved/rejected transitions — only 'cancelled'.",
        requestBody: `{ "status": "cancelled" }`,
        curlExample: `curl -X PATCH ${BASE}/api/hrm/leave/LEAVE_ID \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"status":"cancelled"}'`,
      },
      {
        method: "DELETE", path: "/api/hrm/leave/{id}",
        description: "Delete a leave entry permanently (refunds the balance just like cancel).",
        curlExample: `curl -X DELETE ${BASE}/api/hrm/leave/LEAVE_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/hrm/attendance",
        description: "List attendance records. Filter: ?employee_id=UUID&date=YYYY-MM-DD",
        responseSchema: `[{ id, employee_id, date, clock_in, clock_out, status }]`,
        curlExample: `curl "${BASE}/api/hrm/attendance?date=2026-03-07" \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── Payroll ───────────────────────────────────────────────
  {
    module: "Payroll",
    color: "border-pink-200",
    endpoints: [
      {
        method: "GET", path: "/api/payroll/runs",
        description: "List payroll runs",
        responseSchema: `[{ id, period_start, period_end, status, total_gross, total_deductions, total_net, run_date }]`,
        curlExample: `curl ${BASE}/api/payroll/runs \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/payroll/runs",
        description: "Create a payroll run. Every active employee is added as a line item with statutory deductions applied. Their standing allowances and incentives, plus any payroll-mode expense claims, are folded into gross — allowance_breakdown itemises what each figure is made of.",
        requestBody: `{ "period_start": "YYYY-MM-DD*", "period_end": "YYYY-MM-DD*", "run_date": "YYYY-MM-DD", "notes": "string" }`,
        curlExample: `curl -X POST ${BASE}/api/payroll/runs \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"period_start":"2026-03-01","period_end":"2026-03-31","run_date":"2026-03-28"}'`,
      },
      {
        method: "GET", path: "/api/payroll/runs/{id}/items",
        description: "List payroll line items for a run",
        responseSchema: `[{ id, employee_id, employee_name, basic_salary, allowances, allowance_breakdown: [{ source, kind, label, amount }], deductions, net_pay }]`,
        curlExample: `curl ${BASE}/api/payroll/runs/RUN_ID/items \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/payroll/runs/{id}",
        description: "Get a payroll run with totals and item rollup",
        responseSchema: `{ id, period_start, period_end, status, total_gross, total_net, run_date, payroll_items_count }`,
        curlExample: `curl ${BASE}/api/payroll/runs/RUN_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "DELETE", path: "/api/payroll/runs/{id}",
        description: "Delete a payroll run and its line items. Expense claims folded into the run are returned to draft so they are not left marked as paid with no payslip behind them.",
        responseSchema: `{ success: true, deleted_items: number, claims_reverted: number }`,
        curlExample: `curl -X DELETE ${BASE}/api/payroll/runs/RUN_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/payroll/capabilities",
        description: "List statutory deductions and tax capabilities supported by the user's country",
        responseSchema: `{ country_code, currency, deductions: [{ code, name, employee_rate, employer_rate }] }`,
        curlExample: `curl ${BASE}/api/payroll/capabilities \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── Service Jobs ──────────────────────────────────────────
  {
    module: "Service Jobs",
    color: "border-blue-200",
    endpoints: [
      {
        method: "GET", path: "/api/service-jobs",
        description: "List service jobs. Filter: ?status=draft|scheduled|in_progress|completed&project_id=UUID",
        responseSchema: `[{ id, job_number, title, status, priority, scheduled_date, contact_id }]`,
        curlExample: `curl ${BASE}/api/service-jobs \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/service-jobs",
        description: "Create a service job",
        requestBody: `{ "title": "string*", "contact_id": "uuid", "project_id": "uuid", "priority": "low|medium|high|urgent", "scheduled_date": "YYYY-MM-DD" }`,
        curlExample: `curl -X POST ${BASE}/api/service-jobs \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"title":"HVAC Maintenance","priority":"medium","scheduled_date":"2026-03-15"}'`,
      },
      {
        method: "PATCH", path: "/api/service-jobs/{id}",
        description: "Update a service job (status, assignments, etc.)",
        requestBody: `{ "status": "string", "priority": "string", "notes": "string" }`,
        curlExample: `curl -X PATCH ${BASE}/api/service-jobs/JOB_ID \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"status":"completed"}'`,
      },
    ],
  },

  // ── Projects ──────────────────────────────────────────────
  {
    module: "Projects",
    color: "border-amber-200",
    endpoints: [
      {
        method: "GET", path: "/api/projects",
        description: "List projects. Filter: ?status=active|completed|on_hold",
        responseSchema: `[{ id, name, status, start_date, end_date, budget, contact_id }]`,
        curlExample: `curl ${BASE}/api/projects \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/projects",
        description: "Create a new project",
        requestBody: `{ "name": "string*", "contact_id": "uuid", "budget": number, "start_date": "YYYY-MM-DD" }`,
        curlExample: `curl -X POST ${BASE}/api/projects \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"name":"Website Redesign","budget":15000,"start_date":"2026-04-01"}'`,
      },
      {
        method: "GET", path: "/api/projects/{id}/tasks",
        description: "List project tasks",
        responseSchema: `[{ id, title, status, assignee, due_date, position }]`,
        curlExample: `curl ${BASE}/api/projects/PROJECT_ID/tasks \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/projects/{id}/milestones",
        description: "List project milestones",
        responseSchema: `[{ id, title, due_date, completed }]`,
        curlExample: `curl ${BASE}/api/projects/PROJECT_ID/milestones \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/projects/{id}/costing",
        description: "Get project cost breakdown",
        responseSchema: `{ budget, actual_cost, cost_items, service_jobs, quotations, invoices }`,
        curlExample: `curl ${BASE}/api/projects/PROJECT_ID/costing \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/projects/{id}/time-entries",
        description: "List time entries for a project",
        responseSchema: `[{ id, employee_name, hours, date, description }]`,
        curlExample: `curl ${BASE}/api/projects/PROJECT_ID/time-entries \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── Calendar ──────────────────────────────────────────────
  {
    module: "Calendar",
    color: "border-lime-200",
    endpoints: [
      {
        method: "GET", path: "/api/calendar/events",
        description: "Aggregated calendar feed — pulls activities, meetings, deliveries, leaves, projects, holidays. Filter: ?from=YYYY-MM-DD&to=YYYY-MM-DD",
        responseSchema: `{ events: [{ id, title, start, end, allDay, color, source, href }] }`,
        curlExample: `curl "${BASE}/api/calendar/events?from=2026-03-01&to=2026-03-31" \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/calendars",
        description: "List your personal calendars (Google-Calendar-style colour-coded calendars)",
        responseSchema: `[{ id, name, color, is_visible, is_default }]`,
        curlExample: `curl ${BASE}/api/calendars \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/calendars/events",
        description: "Create a personal calendar event (writes to user_calendar_events). Specify a calendar_id from /api/calendars; defaults to the user's default calendar.",
        requestBody: `{ "calendar_id": "uuid", "title": "string*", "description": "string", "start_at": "ISO8601*", "end_at": "ISO8601", "all_day": boolean, "location": "string" }`,
        curlExample: `curl -X POST ${BASE}/api/calendars/events \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"title":"Team Standup","start_at":"2026-03-10T09:00:00Z","end_at":"2026-03-10T09:30:00Z"}'`,
      },
    ],
  },

  // ── Shipment Tracking ─────────────────────────────────────
  {
    module: "Shipment Tracking",
    color: "border-cyan-200",
    endpoints: [
      {
        method: "GET", path: "/api/tracking",
        description: "List tracked shipments",
        responseSchema: `[{ id, tracking_number, courier, status, origin, destination, estimated_delivery }]`,
        curlExample: `curl ${BASE}/api/tracking \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/tracking",
        description: "Add a new shipment to track",
        requestBody: `{ "tracking_number": "string*", "courier": "string*", "order_id": "uuid" }`,
        curlExample: `curl -X POST ${BASE}/api/tracking \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"tracking_number":"MY123456789","courier":"pos_malaysia"}'`,
      },
      {
        method: "POST", path: "/api/tracking/{id}/refresh",
        description: "Force refresh tracking status from courier API",
        curlExample: `curl -X POST ${BASE}/api/tracking/TRACK_ID/refresh \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/tracking/{id}",
        description: "Get a single tracking record with status history",
        responseSchema: `{ id, tracking_number, courier, status, origin, destination, estimated_delivery, events }`,
        curlExample: `curl ${BASE}/api/tracking/TRACK_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "PATCH", path: "/api/tracking/{id}",
        description: "Update tracking metadata",
        requestBody: `{ "tracking_number": "string", "courier": "string", "notes": "string" }`,
        curlExample: `curl -X PATCH ${BASE}/api/tracking/TRACK_ID \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"notes":"Held at customs"}'`,
      },
      {
        method: "DELETE", path: "/api/tracking/{id}",
        description: "Stop tracking a shipment",
        curlExample: `curl -X DELETE ${BASE}/api/tracking/TRACK_ID \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── Returns & Claims ──────────────────────────────────────
  {
    module: "Returns & Claims",
    color: "border-orange-200",
    endpoints: [
      {
        method: "GET", path: "/api/claims",
        description: "List claims. Filter: ?claim_type=customer|supplier|employee&status=string",
        responseSchema: `{ data: [{ id, claim_number, claim_type, status, title, amount_claimed, currency }], count }`,
        curlExample: `curl "${BASE}/api/claims?claim_type=customer&status=submitted" \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/claims",
        description: "Create a return or expense claim",
        requestBody: `{ "claim_type": "customer|supplier|employee*", "title": "string*", "claim_reason": "string", "amount_claimed": number }`,
        curlExample: `curl -X POST ${BASE}/api/claims \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"claim_type":"customer","title":"Defective Item","claim_reason":"defective","amount_claimed":150}'`,
      },
      {
        method: "POST", path: "/api/claims/{id}/transition",
        description: "Move claim through workflow: draft→submitted→under_review→approved/rejected→settled",
        requestBody: `{ "to_status": "submitted|under_review|approved|rejected|settled|cancelled*", "notes": "string" }`,
        curlExample: `curl -X POST ${BASE}/api/claims/CLAIM_ID/transition \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"to_status":"approved","notes":"Verified"}'`,
      },
      {
        method: "POST", path: "/api/claims/{id}/settle",
        description: "Settle a claim (refund, reimbursement, credit note, etc.)",
        requestBody: `{ "settlement_type": "refund|credit_note|return_to_stock|replacement|write_off|reimbursement*", "amount": number, "payment_method": "string" }`,
        curlExample: `curl -X POST ${BASE}/api/claims/CLAIM_ID/settle \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"settlement_type":"refund","amount":150,"payment_method":"bank_transfer"}'`,
      },
      {
        method: "POST", path: "/api/claims/ocr",
        description: "OCR scan a receipt image for expense claim pre-fill",
        requestBody: `{ "imageUrl": "string" } or { "imageBase64": "string", "mimeType": "string" }`,
        responseSchema: `{ merchant_name, date, total_amount, currency, items }`,
        curlExample: `curl -X POST ${BASE}/api/claims/ocr \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"imageUrl":"https://storage.example.com/receipt.jpg"}'`,
      },
      {
        method: "GET", path: "/api/claims/{id}",
        description: "Get a single claim with full details (lines, events, attachments, settlements)",
        responseSchema: `{ id, claim_number, claim_type, status, title, amount_claimed, claim_lines, claim_events, claim_settlements }`,
        curlExample: `curl ${BASE}/api/claims/CLAIM_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "PATCH", path: "/api/claims/{id}",
        description: "Update a claim (title, amount, notes, etc.)",
        requestBody: `{ "title": "string", "description": "string", "amount_claimed": number, "internal_notes": "string", "claim_reason": "string" }`,
        curlExample: `curl -X PATCH ${BASE}/api/claims/CLAIM_ID \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"amount_claimed":200}'`,
      },
      {
        method: "DELETE", path: "/api/claims/{id}",
        description: "Delete a claim (only draft claims can be deleted)",
        curlExample: `curl -X DELETE ${BASE}/api/claims/CLAIM_ID \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── Documents ─────────────────────────────────────────────
  {
    module: "Documents",
    color: "border-sky-200",
    endpoints: [
      {
        method: "GET", path: "/api/documents",
        description: "List documents. Filter: ?category=receipt&search=invoice&contact_id=UUID&page=1&limit=20",
        responseSchema: `{ data: [{ id, name, file_type, size_bytes, doc_category, tags, created_at }], count }`,
        curlExample: `curl "${BASE}/api/documents?category=receipt&page=1&limit=20" \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/documents/upload",
        description: "Upload a file and create a document record (multipart/form-data)",
        requestBody: `FormData: file* (binary), category (string), description (string), contact_id (uuid), tags (comma-separated)`,
        curlExample: `curl -X POST ${BASE}/api/documents/upload \\\n  ${AUTH_HEADER} \\\n  -F "file=@receipt.pdf" \\\n  -F "category=receipt" \\\n  -F "tags=2026,expenses"`,
      },
      {
        method: "GET", path: "/api/documents/{id}",
        description: "Get a single document with signed download URL",
        curlExample: `curl ${BASE}/api/documents/DOC_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "DELETE", path: "/api/documents/{id}",
        description: "Delete a document and its storage file",
        curlExample: `curl -X DELETE ${BASE}/api/documents/DOC_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "PATCH", path: "/api/documents/{id}",
        description: "Update document metadata (name, category, tags, folder)",
        requestBody: `{ "name": "string", "doc_category": "string", "description": "string", "tags": ["string"], "folder_id": "uuid" }`,
        curlExample: `curl -X PATCH ${BASE}/api/documents/DOC_ID \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"doc_category":"contract","tags":["signed"]}'`,
      },
      {
        method: "GET", path: "/api/documents/{id}/download",
        description: "Redirect to a signed download URL (1-hour expiry)",
        curlExample: `curl -L ${BASE}/api/documents/DOC_ID/download \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── Leads ───────────────────────────────────────────────
  {
    module: "Leads",
    color: "border-cyan-200",
    endpoints: [
      {
        method: "GET", path: "/api/leads",
        description: "List leads. Filter: ?q=search&status=contacted|qualified|converted&source=website|referral|campaign",
        responseSchema: `{ data: [{ id, first_name, last_name, email, phone, company, source, status, score, contacts }], count }`,
        curlExample: `curl "${BASE}/api/leads?status=qualified" \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/leads",
        description: "Create a new lead",
        requestBody: `{ "first_name": "string*", "last_name": "string", "email": "string", "phone": "string", "company": "string", "source": "string", "status": "string", "score": number, "notes": "string", "tags": ["string"], "assigned_to": "string", "contact_id": "uuid" }`,
        responseSchema: `{ id, first_name, last_name, email, status, created_at }`,
        curlExample: `curl -X POST ${BASE}/api/leads \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"first_name":"John","last_name":"Doe","email":"john@example.com","source":"website","status":"new"}'`,
      },
      {
        method: "GET", path: "/api/leads/{id}",
        description: "Get a single lead with full details",
        responseSchema: `{ id, first_name, last_name, email, phone, company, source, status, score, notes, tags, contacts }`,
        curlExample: `curl ${BASE}/api/leads/LEAD_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "PATCH", path: "/api/leads/{id}",
        description: "Update a lead (status, score, notes, etc.)",
        requestBody: `{ "first_name": "string", "last_name": "string", "email": "string", "phone": "string", "company": "string", "source": "string", "status": "contacted|qualified|converted", "score": number, "notes": "string", "tags": ["string"] }`,
        curlExample: `curl -X PATCH ${BASE}/api/leads/LEAD_ID \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"status":"qualified","score":85}'`,
      },
      {
        method: "DELETE", path: "/api/leads/{id}",
        description: "Delete a lead",
        curlExample: `curl -X DELETE ${BASE}/api/leads/LEAD_ID \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── Agent Task Board (Cowork) ──────────────────────────────
  {
    module: "Agent Task Board (Cowork)",
    color: "border-indigo-200",
    endpoints: [
      {
        method: "GET", path: "/api/agent-tasks",
        description: "List agent collaboration tasks. Filter: ?status=open|claimed|done&target_agent=codex",
        responseSchema: `{ data: [{ id, title, status, target_agent, claimed_by_agent, notes, result, created_at }] }`,
        curlExample: `curl "${BASE}/api/agent-tasks?status=open" \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "POST", path: "/api/agent-tasks",
        description: "Create a new shared task for another AI agent to claim",
        requestBody: `{ "title": "string*", "description": "string", "target_agent": "claude|codex|cursor|...", "priority": "low|normal|high|urgent" }`,
        curlExample: `curl -X POST ${BASE}/api/agent-tasks \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"title":"Investigate overdue invoices","target_agent":"codex","priority":"high"}'`,
      },
      {
        method: "POST", path: "/api/agent-tasks/{id}/claim",
        description: "Claim an open task (atomic — only succeeds if still open)",
        requestBody: `{ "agent_name": "string" }`,
        curlExample: `curl -X POST ${BASE}/api/agent-tasks/TASK_ID/claim \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"agent_name":"codex-cli"}'`,
      },
      {
        method: "POST", path: "/api/agent-tasks/{id}/notes",
        description: "Append a chronological progress note (visible to all agents)",
        requestBody: `{ "note": "string*", "agent_name": "string" }`,
        curlExample: `curl -X POST ${BASE}/api/agent-tasks/TASK_ID/notes \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"note":"Found 7 invoices over 30 days","agent_name":"codex"}'`,
      },
      {
        method: "POST", path: "/api/agent-tasks/{id}/complete",
        description: "Mark task done and attach a structured result payload",
        requestBody: `{ "result": { ... }, "agent_name": "string" }`,
        curlExample: `curl -X POST ${BASE}/api/agent-tasks/TASK_ID/complete \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"result":{"summary":"All processed","items":7}}'`,
      },
      {
        method: "GET", path: "/api/agent-tasks/{id}",
        description: "Get a single agent task with notes and result",
        responseSchema: `{ id, title, status, target_agent, claimed_by_agent, notes, result, created_at }`,
        curlExample: `curl ${BASE}/api/agent-tasks/TASK_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "PATCH", path: "/api/agent-tasks/{id}",
        description: "Update task metadata (title, description, priority, target_agent)",
        requestBody: `{ "title": "string", "description": "string", "priority": "low|normal|high|urgent", "target_agent": "string" }`,
        curlExample: `curl -X PATCH ${BASE}/api/agent-tasks/TASK_ID \\\n  ${AUTH_HEADER} \\\n  -H "Content-Type: application/json" \\\n  -d '{"priority":"urgent"}'`,
      },
      {
        method: "DELETE", path: "/api/agent-tasks/{id}",
        description: "Delete an agent task",
        curlExample: `curl -X DELETE ${BASE}/api/agent-tasks/TASK_ID \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/mcp",
        description: "Hosted MCP endpoint (Streamable HTTP transport). Point Claude/Cursor/Cline here with Bearer PAT.",
        responseSchema: `{ server, version, protocolVersion, transport, user, scopes }`,
        curlExample: `curl ${BASE}/api/mcp \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/mcp/health",
        description: "Connection test — returns identity and available tool list",
        responseSchema: `{ ok: true, user, scopes, tool_count, tools: [{ name, scope }] }`,
        curlExample: `curl ${BASE}/api/mcp/health \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── Reference Data ─────────────────────────────────────────
  {
    module: "Reference Data",
    color: "border-zinc-200",
    endpoints: [
      {
        method: "GET", path: "/api/holidays",
        description: "Public holidays for a country/year. Filter: ?country=MY&year=2026",
        responseSchema: `[{ date: "YYYY-MM-DD", name, type: "public|bank", country }]`,
        curlExample: `curl "${BASE}/api/holidays?country=MY&year=2026" \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/fx/rates",
        description: "FX rates relative to a base currency. Filter: ?base=USD",
        responseSchema: `{ base, date, rates: { MYR: number, SGD: number, ... } }`,
        curlExample: `curl "${BASE}/api/fx/rates?base=USD" \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/tax-compliance/countries",
        description: "Supported tax-compliance jurisdictions (e-Invoice / SST / GST / VAT)",
        responseSchema: `[{ country_code, name, schemes: [{ id, label, status }] }]`,
        curlExample: `curl ${BASE}/api/tax-compliance/countries \\\n  ${AUTH_HEADER}`,
      },
      {
        method: "GET", path: "/api/inventory/movements",
        description: "Stock movement ledger. Filter: ?inventory_item_id=UUID&type=in|out|adjust",
        responseSchema: `[{ id, inventory_item_id, type, quantity, reason, reference_type, created_at }]`,
        curlExample: `curl ${BASE}/api/inventory/movements \\\n  ${AUTH_HEADER}`,
      },
    ],
  },

  // ── Data Export ────────────────────────────────────────────
  {
    module: "Data Export",
    color: "border-gray-200",
    endpoints: [
      {
        method: "GET", path: "/api/export",
        description: "Export any data table as CSV. Pass ?type=contacts|leads|deals|activities|notes|products|sales_orders|purchases|suppliers|inventory|quotations|claims|documents|employees|...",
        responseSchema: `text/csv (file download)`,
        curlExample: `curl "${BASE}/api/export?type=contacts" \\\n  ${AUTH_HEADER} -o contacts_export.csv`,
      },
    ],
  },
];

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  function copy() {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }
  return (
    <button
      onClick={copy}
      className="absolute top-2 right-2 p-1.5 rounded-md bg-slate-700 hover:bg-slate-600 text-slate-300 hover:text-white transition-colors"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-green-400" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

function EndpointCard({ ep, baseUrl }: { ep: Endpoint; baseUrl: string }) {
  const [open, setOpen] = useState(false);
  const curlExample = ep.curlExample.replaceAll(BASE, baseUrl);
  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen((p) => !p)}
        className="w-full flex items-center gap-3 px-4 py-3 bg-white hover:bg-slate-50 transition-colors text-left"
      >
        <Badge className={`text-xs font-mono shrink-0 ${METHOD_COLORS[ep.method]}`}>{ep.method}</Badge>
        <code className="text-sm font-mono text-slate-700 flex-1">{ep.path}</code>
        <span className="text-xs text-slate-500 hidden sm:block max-w-[200px] truncate">{ep.description}</span>
        {open ? <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" /> : <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />}
      </button>

      {open && (
        <div className="border-t border-slate-100 px-4 py-4 space-y-4 bg-slate-50">
          <p className="text-sm text-slate-600">{ep.description}</p>

          {ep.requestBody && (
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Request Body</p>
              <pre className="bg-slate-900 text-emerald-300 text-xs rounded-lg p-3 overflow-x-auto">
                <code>{ep.requestBody}</code>
              </pre>
            </div>
          )}

          {ep.responseSchema && (
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Response Schema</p>
              <pre className="bg-slate-900 text-sky-300 text-xs rounded-lg p-3 overflow-x-auto">
                <code>{ep.responseSchema}</code>
              </pre>
            </div>
          )}

          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">cURL Example</p>
            <div className="relative">
              <pre className="bg-slate-900 text-amber-300 text-xs rounded-lg p-3 overflow-x-auto pr-10">
                <code>{curlExample}</code>
              </pre>
              <CopyButton text={curlExample} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── API Token Management ─── */
interface ApiToken {
  id: string;
  name: string;
  token_prefix: string;
  scopes: string[];
  last_used_at: string | null;
  expires_at: string | null;
  revoked: boolean;
  created_at: string;
}

type AccessLevel = "all" | "read-only";

const READ_ONLY_SCOPES: string[] = [
  "contacts.read", "leads.read", "products.read", "inventory.read",
  "sales.read", "deals.read", "quotations.read", "purchases.read",
  "suppliers.read", "accounting.read", "tax.read", "hrm.read",
  "payroll.read", "projects.read", "documents.read", "claims.read",
  "activities.read", "notes.read", "calendar.read",
  "agent-tasks.read",
];

const EXPIRY_OPTIONS: Array<{ id: string; label: string; days: number | null }> = [
  { id: "30",   label: "30 days",  days: 30 },
  { id: "90",   label: "90 days",  days: 90 },
  { id: "365",  label: "1 year",   days: 365 },
  { id: "never", label: "Never",   days: null },
];

function ApiTokensSection() {
  const [tokens, setTokens] = useState<ApiToken[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newTokenName, setNewTokenName] = useState("");
  const [accessLevel, setAccessLevel] = useState<AccessLevel>("all");
  const [expiryId, setExpiryId] = useState<string>("90");
  const [showCreate, setShowCreate] = useState(false);
  const [newlyCreatedToken, setNewlyCreatedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function loadTokens() {
    setLoading(true);
    const res = await fetch("/api/settings/api-tokens");
    if (res.ok) setTokens(await res.json());
    setLoading(false);
  }

  useEffect(() => { loadTokens(); }, []);

  async function handleCreate() {
    if (!newTokenName.trim()) return;
    setCreating(true);
    const expiry = EXPIRY_OPTIONS.find((o) => o.id === expiryId);
    const body: Record<string, unknown> = {
      name: newTokenName.trim(),
      scopes: accessLevel === "read-only" ? READ_ONLY_SCOPES : ["all"],
    };
    if (expiry?.days) body.expires_in_days = expiry.days;

    const res = await fetch("/api/settings/api-tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setCreating(false);
    if (res.ok) {
      const data = await res.json();
      setNewlyCreatedToken(data.token);
      setNewTokenName("");
      setAccessLevel("all");
      setExpiryId("90");
      setShowCreate(false);
      loadTokens();
    }
  }

  async function handleRevoke(id: string) {
    if (!confirm("Revoke this token? It will stop working immediately.")) return;
    await fetch(`/api/settings/api-tokens/${id}`, { method: "DELETE" });
    loadTokens();
  }

  function copyToken(token: string) {
    navigator.clipboard.writeText(token);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const activeTokens = tokens.filter((t) => !t.revoked);

  return (
    <Card className="border-2 border-teal-200 rounded-2xl">
      <CardHeader className="pb-3 px-5 pt-5">
        <CardTitle className="text-base flex items-center gap-2">
          <Key className="h-5 w-5 text-teal-600" />
          Your API Tokens
          <Badge className="bg-teal-50 text-teal-700 border-teal-200 text-xs ml-auto">
            {activeTokens.length} active
          </Badge>
        </CardTitle>
        <p className="text-xs text-slate-500 mt-1">
          Personal API Tokens (PAT) for external integrations, scripts, and automation.
        </p>
      </CardHeader>
      <CardContent className="px-5 pb-5 space-y-4">
        {newlyCreatedToken && (
          <div className="bg-emerald-50 border-2 border-emerald-200 rounded-xl p-4">
            <p className="text-sm font-semibold text-emerald-800 mb-2 flex items-center gap-1.5">
              <Shield className="h-4 w-4" /> Token Created — Copy it now!
            </p>
            <p className="text-xs text-emerald-700 mb-3">This token will only be shown once. Store it securely.</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 bg-white border border-emerald-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 truncate">
                {newlyCreatedToken}
              </code>
              <Button size="sm" onClick={() => copyToken(newlyCreatedToken)} className="bg-emerald-600 hover:bg-emerald-700 text-white shrink-0">
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              </Button>
            </div>
            <Button size="sm" variant="ghost" className="mt-2 text-xs text-emerald-600" onClick={() => setNewlyCreatedToken(null)}>
              I&apos;ve copied it, dismiss
            </Button>
          </div>
        )}

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-slate-500 py-3">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading tokens…
          </div>
        ) : activeTokens.length === 0 ? (
          <div className="text-center py-6 text-sm text-slate-400">
            No API tokens yet. Create one to connect external tools.
          </div>
        ) : (
          <div className="space-y-2">
            {activeTokens.map((t) => (
              <div key={t.id} className="flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 bg-slate-50">
                <div className="flex items-center gap-3 min-w-0">
                  <Key className="h-4 w-4 text-slate-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800">{t.name}</p>
                    <p className="text-xs text-slate-400 font-mono">{t.token_prefix}…</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {t.last_used_at && (
                    <span className="text-xs text-slate-400 hidden sm:block">
                      Last used {new Date(t.last_used_at).toLocaleDateString()}
                    </span>
                  )}
                  <Button size="sm" variant="ghost" className="text-red-500 hover:text-red-700 hover:bg-red-50" onClick={() => handleRevoke(t.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {showCreate ? (
          <div className="border border-teal-200 bg-teal-50/50 rounded-xl p-4 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600">Token name</label>
              <Input
                value={newTokenName}
                onChange={(e) => setNewTokenName(e.target.value)}
                placeholder="e.g. Zapier integration, n8n bot, my MacBook"
                autoFocus
                onKeyDown={(e) => e.key === "Enter" && handleCreate()}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600">
                Access level <span className="text-teal-600">· {accessLevel === "all" ? "Full access" : "Read-only"}</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAccessLevel("all")}
                  aria-pressed={accessLevel === "all"}
                  className={`text-left rounded-lg border-2 px-3 py-2 transition-all relative ${
                    accessLevel === "all"
                      ? "border-teal-600 bg-teal-600 text-white shadow-sm ring-2 ring-teal-200"
                      : "border-slate-200 bg-white hover:border-teal-400 hover:bg-teal-50"
                  }`}
                >
                  {accessLevel === "all" && (
                    <Check className="h-3.5 w-3.5 absolute top-1.5 right-1.5" />
                  )}
                  <p className={`text-sm font-semibold ${accessLevel === "all" ? "text-white" : "text-slate-800"}`}>Full access</p>
                  <p className={`text-[11px] mt-0.5 ${accessLevel === "all" ? "text-teal-50" : "text-slate-500"}`}>Read &amp; write everything</p>
                </button>
                <button
                  type="button"
                  onClick={() => setAccessLevel("read-only")}
                  aria-pressed={accessLevel === "read-only"}
                  className={`text-left rounded-lg border-2 px-3 py-2 transition-all relative ${
                    accessLevel === "read-only"
                      ? "border-teal-600 bg-teal-600 text-white shadow-sm ring-2 ring-teal-200"
                      : "border-slate-200 bg-white hover:border-teal-400 hover:bg-teal-50"
                  }`}
                >
                  {accessLevel === "read-only" && (
                    <Check className="h-3.5 w-3.5 absolute top-1.5 right-1.5" />
                  )}
                  <p className={`text-sm font-semibold ${accessLevel === "read-only" ? "text-white" : "text-slate-800"}`}>Read-only</p>
                  <p className={`text-[11px] mt-0.5 ${accessLevel === "read-only" ? "text-teal-50" : "text-slate-500"}`}>
                    All <code className={accessLevel === "read-only" ? "text-white" : ""}>*.read</code> scopes
                  </p>
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Need fine-grained control (per-module scopes)? Use the{" "}
                <a href="#" onClick={(e) => { e.preventDefault(); window.location.hash = ""; }} className="text-teal-600 hover:underline">
                  AI Connections wizard
                </a>{" "}
                tab — it lets you toggle each module independently.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600">
                Expiry <span className="text-teal-600">· {EXPIRY_OPTIONS.find((o) => o.id === expiryId)?.label}</span>
              </label>
              <div className="grid grid-cols-4 gap-2">
                {EXPIRY_OPTIONS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setExpiryId(o.id)}
                    aria-pressed={expiryId === o.id}
                    className={`rounded-lg border-2 px-2 py-2 text-xs font-semibold transition-all ${
                      expiryId === o.id
                        ? "border-teal-600 bg-teal-600 text-white shadow-sm ring-2 ring-teal-200"
                        : "border-slate-200 bg-white text-slate-700 hover:border-teal-400 hover:bg-teal-50"
                    }`}
                  >
                    {expiryId === o.id && <Check className="h-3 w-3 inline mr-1 -mt-0.5" />}
                    {o.label}
                  </button>
                ))}
              </div>
              {expiryId === "never" && (
                <p className="text-[11px] text-amber-700">
                  ⚠️ Never-expiring tokens are convenient but riskier — rotate them whenever you change machines.
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <Button
                onClick={handleCreate}
                disabled={creating || !newTokenName.trim()}
                className="bg-teal-600 hover:bg-teal-700 text-white"
              >
                {creating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Key className="h-4 w-4 mr-2" />}
                Generate
              </Button>
              <Button variant="ghost" onClick={() => setShowCreate(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="outline" onClick={() => setShowCreate(true)} className="w-full border-dashed">
            <Plus className="h-4 w-4 mr-2" /> Generate New Token
          </Button>
        )}
      </CardContent>
    </Card>
  );
}


export default function DeveloperApiPage() {
  const [baseUrl, setBaseUrl] = useState(BASE);
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<"ai" | "usage" | "tokens" | "docs">("ai");

  useEffect(() => {
    setBaseUrl(window.location.origin);
  }, []);

  const filteredGroups = search.trim()
    ? API_GROUPS.map((g) => ({
        ...g,
        endpoints: g.endpoints.filter(
          (ep) =>
            ep.path.toLowerCase().includes(search.toLowerCase()) ||
            ep.description.toLowerCase().includes(search.toLowerCase()) ||
            g.module.toLowerCase().includes(search.toLowerCase())
        ),
      })).filter((g) => g.endpoints.length > 0)
    : API_GROUPS;

  const totalEndpoints = API_GROUPS.reduce((sum, g) => sum + g.endpoints.length, 0);

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/dashboard/settings" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 transition-colors">
          <ArrowLeft className="w-4 h-4" />
          Settings
        </Link>
      </div>

      <div className="crm-shell rounded-2xl p-5">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-teal-50">
            <Code2 className="h-5 w-5 text-teal-600" />
          </div>
          <div>
            <h1 className="crm-title text-2xl font-semibold text-slate-900">Developer API</h1>
            <p className="mt-1 text-sm text-slate-500">
              MCP connectors, API tokens &amp; {totalEndpoints} REST endpoints
            </p>
          </div>
        </div>
      </div>

      {/* Tab selector */}
      <div className="flex gap-1 bg-slate-100 rounded-xl p-1">
        <button
          onClick={() => setActiveTab("ai")}
          className={`flex-1 text-sm font-medium py-2.5 rounded-lg transition-colors ${
            activeTab === "ai" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
          }`}
        >
          <Sparkles className="h-4 w-4 inline mr-1.5 -mt-0.5" />
          AI Connections
        </button>
        <button
          onClick={() => setActiveTab("usage")}
          className={`flex-1 text-sm font-medium py-2.5 rounded-lg transition-colors ${
            activeTab === "usage" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
          }`}
        >
          <Activity className="h-4 w-4 inline mr-1.5 -mt-0.5" />
          Usage
        </button>
        <button
          onClick={() => setActiveTab("tokens")}
          className={`flex-1 text-sm font-medium py-2.5 rounded-lg transition-colors ${
            activeTab === "tokens" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
          }`}
        >
          <Key className="h-4 w-4 inline mr-1.5 -mt-0.5" />
          API Tokens
        </button>
        <button
          onClick={() => setActiveTab("docs")}
          className={`flex-1 text-sm font-medium py-2.5 rounded-lg transition-colors ${
            activeTab === "docs" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
          }`}
        >
          <Code2 className="h-4 w-4 inline mr-1.5 -mt-0.5" />
          API Documentation
        </button>
      </div>

      {activeTab === "ai" ? (
        <AiConnectionsTab />
      ) : activeTab === "usage" ? (
        <UsageTab />
      ) : activeTab === "tokens" ? (
        <div className="space-y-6">
          {/* OAuth-first hint for MCP users */}
          <Card className="border-emerald-200 bg-emerald-50 rounded-2xl">
            <CardContent className="p-4 text-sm text-emerald-900 space-y-1.5">
              <p className="flex items-center gap-2 font-semibold">
                <Sparkles className="h-4 w-4" />
                Connecting Codex, Claude, or ChatGPT? Skip the token.
              </p>
              <p className="text-xs">
                Modern MCP clients support OAuth 2.1 natively — head to{" "}
                <button
                  onClick={() => setActiveTab("ai")}
                  className="underline font-medium hover:text-emerald-700"
                >
                  AI Connections
                </button>{" "}
                for the one-click flow. No token to copy or rotate. Personal API Tokens below are for{" "}
                <strong>REST API scripts</strong>, CI/CD pipelines, Zapier/n8n, and advanced PAT-based MCP setups.
              </p>
            </CardContent>
          </Card>

          {/* Auth info */}
          <Card className="border-amber-200 bg-amber-50 rounded-2xl">
            <CardContent className="p-4 text-sm text-amber-800 space-y-2">
              <p>
                <strong>How authentication works:</strong> Generate your own Personal API Token (PAT) below — it
                starts with <code className="bg-amber-100 rounded px-1">opc_pat_…</code> and is tied to your user
                account. Send it in the <code className="bg-amber-100 rounded px-1">Authorization: Bearer TOKEN</code> header.
              </p>
              <p className="text-xs">
                The server validates the PAT, looks up your user, and scopes all data access to you via row-level security.
                You <strong>do not</strong> need (and should never have) the admin&apos;s Supabase service key. Your PAT
                is the only credential required for scripts, Zapier / n8n, or any third-party integration.
              </p>
              <p className="text-xs text-amber-700">
                Cookie-based sessions (from this browser) also work automatically — no header needed when calling
                the API from your own frontend.
              </p>
            </CardContent>
          </Card>

          {/* API Tokens */}
          <ApiTokensSection />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              placeholder="Search endpoints by path, description, or module..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 rounded-xl"
            />
          </div>

          {/* API groups */}
          <div className="space-y-6">
            {filteredGroups.map((group) => (
              <Card key={group.module} className={`border-2 ${group.color} rounded-2xl overflow-hidden`}>
                <CardHeader className="pb-2 px-5 pt-4">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Button variant="outline" size="sm" className="rounded-lg h-7 text-xs pointer-events-none border-slate-200">
                      {group.module}
                    </Button>
                    <span className="text-xs text-slate-400 font-normal">{group.endpoints.length} endpoints</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-5 pb-5 space-y-2">
                  {group.endpoints.map((ep) => (
                    <EndpointCard key={`${ep.method}-${ep.path}`} ep={ep} baseUrl={baseUrl} />
                  ))}
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">
            <strong>Base URL:</strong> <code className="bg-slate-200 px-1.5 py-0.5 rounded">{baseUrl}</code> — cURL examples above use this automatically.
          </div>
        </div>
      )}
    </div>
  );
}
