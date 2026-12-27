import { createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import { PurchaseOrderDetailView } from "@/modules/purchases/views/PurchaseOrderDetailView";
import { requireModule } from "@/lib/moduleGuard";

export default async function PurchaseOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireModule("purchases");
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: order }, { data: inventoryItems }] = await Promise.all([
    supabase
      .from("purchase_orders")
      .select("*, suppliers(id, name, email, contact_name, phone, payment_terms, currency), purchase_order_items(*, inventory_items(id, name, sku, uom, on_hand_qty))")
      .eq("id", id)
      .eq("user_id", user.id)
      .single(),
    supabase
      .from("inventory_items")
      .select("id, name, sku, uom")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("name")
      .limit(200),
  ]);

  if (!order) notFound();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return <PurchaseOrderDetailView order={order as any} inventoryItems={inventoryItems ?? []} />;
}
