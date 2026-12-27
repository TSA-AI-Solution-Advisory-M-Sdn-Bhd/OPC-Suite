import { NextResponse } from "next/server";
import { encryptApiKey, decryptApiKey } from "@/lib/crypto/encrypt";
import { ALL_PROVIDERS, PROVIDER_INFO, isOpenAICompatible, type AIProviderName } from "@/lib/ai/models";
import { getAuthUser, unauthorized } from "@/lib/api/auth";

export async function GET() {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { data } = await supabase
    .from("user_profiles")
    .select("ai_provider, ai_api_key_encrypted, ai_model_preference")
    .eq("id", user.id)
    .single();

  if (!data?.ai_api_key_encrypted) {
    return NextResponse.json({ hasKey: false, provider: "openai", model: "", preview: "" });
  }

  let preview = "";
  try {
    const plain = decryptApiKey(data.ai_api_key_encrypted);
    preview = plain.slice(0, 5) + "..." + plain.slice(-4);
  } catch {
    preview = "***";
  }

  return NextResponse.json({
    hasKey: true,
    provider: data.ai_provider || "openai",
    model: data.ai_model_preference || "",
    preview,
  });
}

async function validateOpenAICompatibleKey(apiKey: string, baseURL: string): Promise<void> {
  const res = await fetch(`${baseURL}/models`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`API key validation failed (${res.status}): ${body.slice(0, 200)}`);
  }
}

async function validateKey(provider: AIProviderName, apiKey: string): Promise<void> {
  const meta = PROVIDER_INFO[provider];

  // OpenRouter exposes a dedicated auth endpoint that returns the
  // current key's metadata (limit, usage). Unlike most providers, its
  // `/models` endpoint is PUBLIC — would 200 even with a bogus key —
  // so we must hit `/auth/key` instead to actually verify the credential.
  if (provider === "openrouter") {
    const res = await fetch("https://openrouter.ai/api/v1/auth/key", {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Invalid OpenRouter API key (${res.status}): ${body.slice(0, 200)}`);
    }
    return;
  }

  if (provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-3-5-haiku-20241022",
        max_tokens: 1,
        messages: [{ role: "user", content: "hi" }],
      }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({})) as Record<string, unknown>;
      const errObj = body.error as Record<string, string> | undefined;
      if (errObj?.type === "authentication_error") {
        throw new Error("Invalid Anthropic key");
      }
    }
    return;
  }

  if (provider === "google") {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: "hi" }] }],
          generationConfig: { maxOutputTokens: 1 },
        }),
      }
    );
    if (!res.ok) throw new Error("Invalid Google AI key");
    return;
  }

  if (isOpenAICompatible(provider)) {
    try {
      await validateOpenAICompatibleKey(apiKey, meta.baseURL);
    } catch {
      const chatRes = await fetch(`${meta.baseURL}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "test",
          messages: [{ role: "user", content: "hi" }],
          max_tokens: 1,
        }),
      });
      if (chatRes.status === 401 || chatRes.status === 403) {
        throw new Error(`Invalid ${meta.name} API key`);
      }
    }
    return;
  }
}

export async function POST(request: Request) {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { provider, apiKey, model, testOnly } = await request.json();

  if (!provider) {
    return NextResponse.json({ error: "Missing provider" }, { status: 400 });
  }

  if (!ALL_PROVIDERS.includes(provider)) {
    return NextResponse.json({ error: "Invalid provider" }, { status: 400 });
  }

  if (!apiKey) {
    return NextResponse.json({ error: "Missing apiKey" }, { status: 400 });
  }

  try {
    await validateKey(provider as AIProviderName, apiKey);
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Key validation failed" },
      { status: 400 }
    );
  }

  if (testOnly) {
    return NextResponse.json({ valid: true, providerName: PROVIDER_INFO[provider as AIProviderName].name });
  }

  const encrypted = encryptApiKey(apiKey);
  const preview = apiKey.slice(0, 5) + "..." + apiKey.slice(-4);

  const { error } = await supabase
    .from("user_profiles")
    .upsert(
      {
        id: user.id,
        ai_provider: provider,
        ai_api_key_encrypted: encrypted,
        ai_model_preference: model || null,
      },
      { onConflict: "id" }
    );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    hasKey: true,
    provider,
    model: model || "",
    preview,
  });
}

export async function DELETE() {
  const { supabase, user } = await getAuthUser();
  if (!user) return unauthorized();

  const { error } = await supabase
    .from("user_profiles")
    .upsert(
      {
        id: user.id,
        ai_provider: "openai",
        ai_api_key_encrypted: null,
        ai_model_preference: null,
      },
      { onConflict: "id" }
    );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
