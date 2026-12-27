import { NextRequest, NextResponse } from "next/server";
import { chunkAndEmbed } from "@/lib/openai/rag";
import { getUserOpenAIKey } from "@/lib/openai/client";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET(request: NextRequest) {
  const guard = await requireScope(request, "products.read");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q");
  const category = searchParams.get("category");

  let query = supabase
    .from("products")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (q) {
    const sq = q.replace(/[%_,().]/g, "");
    query = query.or(`name.ilike.%${sq}%,description.ilike.%${sq}%,category.ilike.%${sq}%`);
  }
  // Was accepted on the wire but never applied.
  if (category) query = query.eq("category", category);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const guard = await requireScope(request, "products.write");
  if (guard) return guard;
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const raw = await request.json();
  const ALLOWED = ["name", "sku", "description", "category", "price", "cost", "currency", "unit", "tax_rate", "barcode", "image_url", "is_active", "min_stock", "weight", "dimensions", "notes", "specifications", "photos"];
  const body: Record<string, unknown> = {};
  for (const k of ALLOWED) { if (k in raw) body[k] = raw[k]; }

  const { data: product, error } = await supabase
    .from("products")
    .insert({ ...body, user_id: user.id } as never)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Ingest product info into RAG
  const ragContent = [
    `Product: ${product.name}`,
    product.description ? `Description: ${product.description}` : "",
    product.price ? `Price: ${product.currency} ${product.price}` : "",
    product.sku ? `SKU: ${product.sku}` : "",
    product.category ? `Category: ${product.category}` : "",
    product.specifications ? `Specifications: ${product.specifications}` : "",
  ].filter(Boolean).join("\n");

  getUserOpenAIKey(user.id).then(key =>
    chunkAndEmbed(key, user.id, product.id, ragContent, { source: "product_profile" })
  ).catch(console.error);

  return NextResponse.json(product, { status: 201 });
}
