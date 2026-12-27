import { NextRequest, NextResponse } from "next/server";
import { getAIForUser, NoApiKeyError } from "@/lib/ai/provider";
import { extractReceiptInfo } from "@/lib/ocr/vision";
import { getBase64SizeBytes, MAX_BASE64_IMAGE_BYTES } from "@/lib/utils/base64";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function POST(request: NextRequest) {
  const { user } = await getAuthUser();
  if (!user) return unauthorized();

  const body = await request.json();
  const { imageUrl, imageBase64, mimeType } = body;

  if (imageBase64) {
    const rawSize = getBase64SizeBytes(imageBase64);
    if (rawSize > MAX_BASE64_IMAGE_BYTES) {
      const mb = (rawSize / 1024 / 1024).toFixed(1);
      const maxMb = (MAX_BASE64_IMAGE_BYTES / 1024 / 1024).toFixed(0);
      return NextResponse.json(
        { error: `Image is ${mb} MB — please use a photo under ${maxMb} MB.` },
        { status: 413 }
      );
    }
  }

  let url = imageUrl;
  if (!url && imageBase64) {
    url = `data:${mimeType || "image/jpeg"};base64,${imageBase64}`;
  }
  if (!url) return NextResponse.json({ error: "imageUrl or imageBase64 required" }, { status: 400 });

  try {
    const { model } = await getAIForUser(user.id);
    const { data } = await extractReceiptInfo(url, model);
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof NoApiKeyError) {
      return NextResponse.json({ error: err.message }, { status: 402 });
    }
    console.error("OCR failed:", err);
    return NextResponse.json({ error: "OCR failed" }, { status: 500 });
  }
}
