import { createOpenAI } from "@ai-sdk/openai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { type LanguageModel } from "ai";
import { createClient } from "@/lib/supabase/server";
import { decryptApiKey } from "@/lib/crypto/encrypt";
import {
  DEFAULT_MODELS,
  PROVIDER_INFO,
  isOpenAICompatible,
  type AIProviderName,
} from "./models";

export type { AIProviderName };
export { PROVIDER_MODELS, PROVIDER_INFO } from "./models";

export interface AIProviderResult {
  model: LanguageModel;
  isUserKey: true;
  providerName: AIProviderName;
  modelId: string;
}

export class NoApiKeyError extends Error {
  constructor() {
    super(
      "No AI API key configured. Please add your own API key in Settings → AI."
    );
    this.name = "NoApiKeyError";
  }
}

function createModelForProvider(
  provider: AIProviderName,
  apiKey: string,
  modelId: string
): LanguageModel {
  if (provider === "anthropic") {
    return createAnthropic({ apiKey })(modelId);
  }

  if (provider === "google") {
    return createGoogleGenerativeAI({ apiKey })(modelId);
  }

  if (isOpenAICompatible(provider)) {
    const meta = PROVIDER_INFO[provider];
    return createOpenAI({ apiKey, baseURL: meta.baseURL })(modelId);
  }

  return createOpenAI({ apiKey })(modelId);
}

export async function getAIForUser(
  userId: string
): Promise<AIProviderResult> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("user_profiles")
    .select("ai_provider, ai_api_key_encrypted, ai_model_preference")
    .eq("id", userId)
    .single();

  const provider = (data?.ai_provider as AIProviderName) || "openai";

  if (!data?.ai_api_key_encrypted) {
    throw new NoApiKeyError();
  }

  const modelId = data.ai_model_preference || DEFAULT_MODELS[provider];
  const apiKey = decryptApiKey(data.ai_api_key_encrypted);
  const model = createModelForProvider(provider, apiKey, modelId);
  return { model, isUserKey: true, providerName: provider, modelId };
}
