import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { reserveStock, deductStock, releaseStock } from "@/modules/inventory/services/stockEngine";
import { requireScope } from "@/lib/auth/requireScope";

import { flowFromSettings, transitionsForFlow, type SOStatus } from "@/lib/sales/orderFlow";
import { getAuthUser, unauthorized } from "@/lib/api/auth";
import { orderOutstanding } from "@/lib/accounting/payments";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireScope(request, "sales.write");
  if (guard) return guard;
  const { id } = await params;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { to_status, payment_slip_url, payment_slip_path } = body as {
    to_status: SOStatus;
    payment_slip_url?: string;
    payment_slip_path?: string;
  };

  // Load user's automation settings
  const { data: userProfile } = await supabase
    .from("user_profiles")
    .select("automation_settings")
    .eq("id", user.id)
    .single();

  const autoSettings = (userProfile?.automation_settings ?? {}) as {
    inventory_enabled?: boolean;
    accounting_enabled?: boolean;
    tax_enabled?: boolean;
  };
  // Default all flags to true if not explicitly set
  const autoFlags = {
    inventory_enabled: autoSettings.inventory_enabled !== false,
    accounting_enabled: autoSettings.accounting_enabled !== false,
    tax_enabled: autoSettings.tax_enabled !== false,
  };

  // Load full SO with items
  const { data: so, error: soErr } = await supabase
    .from("sales_orders")
    .select("*, sales_order_items(*, inventory_items(id, on_hand_qty, reserved_qty))")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (soErr || !so) return NextResponse.json({ error: "Sales order not found" }, { status: 404 });

  const currentStatus = so.status as SOStatus;
  // The stage list is per workspace: a services business runs
  // draft → confirmed → delivered with nothing to ship. Defaults to the full
  // chain when unconfigured.
  const flow = flowFromSettings(userProfile?.automation_settings);
  const allowed = transitionsForFlow(flow)[currentStatus] ?? [];

  if (!allowed.includes(to_status)) {
    return NextResponse.json({
      error:
        `Cannot transition from '${currentStatus}' to '${to_status}'. Allowed: ${allowed.join(", ") || "none"}. ` +
        `This workspace's sales order flow is ${flow.join(" → ")} — change it in Settings → Automation if it does not match how you work.`,
    }, { status: 422 });
  }

  const soItems = (so.sales_order_items ?? []).map((item: {
    item_id: string | null;
    qty: number;
    unit_price: number;
  }) => ({
    item_id: item.item_id ?? "",
    qty: Number(item.qty),
    unit_cost: Number(item.unit_price),
  })).filter((i: { item_id: string }) => i.item_id);

  // Handle inventory side-effects per transition (respects automation_settings.inventory_enabled)
  if (autoFlags.inventory_enabled) {
    if (to_status === "confirmed") {
      const result = await reserveStock(user.id, id, soItems);
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: 422 });
      }
    }

    if (to_status === "delivered" || to_status === "shipped") {
      const flags = (so.automation_flags ?? {}) as Record<string, unknown>;
      const alreadyDeducted = flags.inventory_deducted;
      if (!alreadyDeducted) {
        const result = await deductStock(user.id, id, soItems);
        if (!result.ok) {
          return NextResponse.json({ error: result.error }, { status: 422 });
        }
      }
    }

    if (to_status === "cancelled") {
      // Only release if was confirmed or later
      if (["confirmed", "processing", "shipped"].includes(currentStatus)) {
        await releaseStock(user.id, soItems);
      }
    }
  }

  // Update SO status
  const existingFlags = (so.automation_flags ?? {}) as Record<string, unknown>;
  const flagUpdates: Record<string, unknown> = {
    ...existingFlags,
    [`transitioned_to_${to_status}`]: new Date().toISOString(),
  };

  if ((to_status === "delivered" || to_status === "shipped") && autoFlags.inventory_enabled && !existingFlags.inventory_deducted) {
    flagUpdates.inventory_deducted = new Date().toISOString();
  }

  const updatePayload: Record<string, unknown> = {
    status: to_status,
    automation_flags: flagUpdates,
  };

  if (payment_slip_url) updatePayload.payment_slip_url = payment_slip_url;
  if (payment_slip_path) updatePayload.payment_slip_path = payment_slip_path;
  if (to_status === "delivered") updatePayload.paid_at = new Date().toISOString();

  const { data: updated, error: upErr } = await supabase
    .from("sales_orders")
    .update(updatePayload)
    .eq("id", id)
    .eq("user_id", user.id)
    .select()
    .single();

  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 });

  // Fire automation: accounting + tax (if delivered or confirmed).
  // Cast: by this point the SO has been transitioned to confirmed/delivered,
  // so total + currency are guaranteed populated even though the column types
  // are nullable.
  const updatedSafe = {
    ...updated,
    total: Number(updated.total ?? 0),
    currency: updated.currency ?? "USD",
    automation_flags: (updated.automation_flags ?? {}) as Record<string, unknown>,
  };
  if (to_status === "delivered" || to_status === "confirmed") {
    // Wait for it, so the caller gets the order with its payment applied.
    try {
      await triggerAutomation(user.id, updatedSafe, to_status, autoFlags);
    } catch (err: unknown) {
      console.error("Automation trigger failed:", err);
    }
    const { data: current } = await supabase
      .from("sales_orders")
      .select()
      .eq("id", id)
      .eq("user_id", user.id)
      .single();
    if (current) return NextResponse.json(current);
  }

  return NextResponse.json(updated);
}

async function triggerAutomation(
  userId: string,
  so: {
    id: string;
    contact_id: string | null;
    so_number: string;
    total: number;
    currency: string;
    automation_flags: Record<string, unknown> | null;
  },
  toStatus: string,
  flags: { accounting_enabled: boolean; tax_enabled: boolean }
) {
  const admin = getAdminClient();
  // Both automations write this column, so each keeps what the other added.
  let automationFlags = { ...(so.automation_flags ?? {}) };

  // Create payment record on delivery (AR) — respects accounting_enabled flag
  if (toStatus === "delivered" && flags.accounting_enabled) {
    const alreadyCreated = so.automation_flags?.accounting_payment_created;
    if (!alreadyCreated) {
      // Only what is still owed: a deposit may already be on record.
      const { data: money } = await admin
        .from("sales_orders")
        .select("total, freight_charges, amount_paid")
        .eq("id", so.id)
        .single();
      const remaining = orderOutstanding(money ?? so);
      let paymentId: string | undefined;

      if (remaining > 0) {
        const { data: pr, error: paymentErr } = await admin.from("payment_records").insert({
          user_id: userId,
          direction: "inbound",
          source_type: "sales_order",
          source_id: so.id,
          contact_id: so.contact_id,
          amount: remaining,
          currency: so.currency,
          reference: so.so_number,
          paid_at: new Date().toISOString().split("T")[0],
          notes: `Auto-created on SO delivery: ${so.so_number}`,
        }).select("id").single();
        if (paymentErr) throw new Error(`Payment not recorded for ${so.so_number}: ${paymentErr.message}`);
        paymentId = pr.id;
      }

      automationFlags = {
        ...automationFlags,
        accounting_payment_created: new Date().toISOString(),
        ...(paymentId ? { payment_record_id: paymentId } : {}),
      };
      await admin.from("sales_orders").update({ automation_flags: automationFlags as never }).eq("id", so.id);
    }
  }

  // Create tax invoice on confirmed (if not already created) — respects tax_enabled flag
  const taxAlreadyCreated = so.automation_flags?.tax_invoice_created;
  if (!taxAlreadyCreated && so.contact_id && flags.tax_enabled) {
    try {
      const { data: existingInv } = await admin
        .from("tax_invoices")
        .select("id")
        .eq("source_type", "sales_order")
        .eq("source_id", so.id)
        .eq("user_id", userId)
        .maybeSingle();

      if (!existingInv) {
        const { data: soFull } = await admin
          .from("sales_orders")
          .select("*, sales_order_items(*)")
          .eq("id", so.id)
          .single();

        if (soFull) {
          const items = (soFull.sales_order_items ?? []) as Array<{
            description?: string; qty: number; unit_price: number; discount_pct?: number; total?: number;
          }>;
          const lines = items.map((item) => {
            const subtotal = Number(item.qty) * Number(item.unit_price);
            const discount = subtotal * (Number(item.discount_pct ?? 0) / 100);
            return {
              description: item.description ?? "Item",
              qty: Number(item.qty),
              unit_price: Number(item.unit_price),
              tax_rate: 0, tax_amount: 0,
              subtotal,
              total: Number(item.total ?? subtotal - discount),
            };
          });
          const total = lines.reduce((s, l) => s + l.total, 0);
          const subtotalSum = lines.reduce((s, l) => s + l.subtotal, 0);
          const invNum = `INV-SO-${so.id.slice(0, 6).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;

          const { data: invoice } = await admin.from("tax_invoices").insert({
            user_id: userId,
            country_code: "MY",
            tax_type: "SST",
            invoice_type: "invoice",
            invoice_number: invNum,
            source_type: "sales_order",
            source_id: so.id,
            currency: so.currency ?? "MYR",
            subtotal: subtotalSum, total_tax: 0, total, total_discount: 0,
          }).select("id").single();

          if (invoice && lines.length > 0) {
            await admin.from("tax_invoice_lines").insert(
              lines.map((l, i) => ({ ...l, tax_invoice_id: invoice.id, user_id: userId, line_number: i + 1 }))
            );
          }
        }
      }

      await admin.from("sales_orders").update({
        automation_flags: {
          ...automationFlags,
          tax_invoice_created: new Date().toISOString(),
        } as never,
      }).eq("id", so.id);
    } catch (err) {
      console.error("Tax invoice automation failed for SO:", so.id, err);
    }
  }
}
