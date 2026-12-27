import { NextRequest, NextResponse } from "next/server";
import { getAIForUser, NoApiKeyError } from "@/lib/ai/provider";
import { extractProductInfo } from "@/lib/ocr/vision";
import { requireScope } from "@/lib/auth/requireScope";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function POST(request: NextRequest) {
  const guard = await requireScope(request, "products.write");
  if (guard) return guard;
  const { user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { imageUrl } = body;
  if (!imageUrl) return NextResponse.json({ error: "imageUrl required" }, { status: 400 });

  try {
    const { model } = await getAIForUser(user.id);
    const { data } = await extractProductInfo(imageUrl, model);
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof NoApiKeyError) {
      return NextResponse.json({ error: err.message }, { status: 402 });
    }
    console.error("OCR failed:", err);
    return NextResponse.json({ error: "OCR failed" }, { status: 500 });
  }
}
