import { NextRequest, NextResponse } from "next/server";
import { testProviderConnection } from "@/lib/tracking/providers";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function POST(request: NextRequest) {
  const { user } = await getAuthUser();
  if (!user) return unauthorized();

  const credentials = await request.json();
  if (!credentials?.provider || !credentials?.api_key) {
    return NextResponse.json({ error: "provider and api_key are required" }, { status: 400 });
  }

  const result = await testProviderConnection(credentials);
  return NextResponse.json(result, { status: result.ok ? 200 : 422 });
}
