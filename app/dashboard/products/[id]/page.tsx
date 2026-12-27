import { createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import { ProductDetailView } from "@/modules/products/views/ProductDetailView";
import { requireModule } from "@/lib/moduleGuard";

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("products");
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [productResult, brochuresResult] = await Promise.all([
    supabase.from("products").select("*").eq("id", id).eq("user_id", user.id).single(),
    supabase.from("product_brochures").select("*").eq("product_id", id).eq("user_id", user.id).order("created_at", { ascending: false }),
  ]);

  if (!productResult.data) notFound();

  return (
    <ProductDetailView
      product={productResult.data}
      initialBrochures={brochuresResult.data ?? []}
    />
  );
}
