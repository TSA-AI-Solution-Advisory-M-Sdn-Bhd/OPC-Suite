import { createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import { SalesOrderDetailView } from "@/modules/sales-orders/views/SalesOrderDetailView";
import { requireModule } from "@/lib/moduleGuard";

export default async function SalesOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireModule("sales_orders");
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: order }, { data: products }] = await Promise.all([
    supabase
      .from("sales_orders")
      .select("*, contacts(id, name, email, phone), sales_order_items(*, products(name, sku))")
      .eq("id", id)
      .eq("user_id", user.id)
      .single(),
    supabase
      .from("products")
      .select("id, name, sku, price")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("name")
      .limit(200),
  ]);

  if (!order) notFound();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return <SalesOrderDetailView order={order as any} products={products ?? []} />;
}
