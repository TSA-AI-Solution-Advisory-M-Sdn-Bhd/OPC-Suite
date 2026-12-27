export type AIProviderName =
  | "openai"
  | "anthropic"
  | "google"
  | "deepseek"
  | "minimax"
  | "zhipu"
  | "moonshot"
  | "qwen"
  | "yi"
  | "baichuan"
  | "xai"
  | "mistral"
  | "groq"
  | "openrouter";

export type ProviderGroup = "international" | "china";

export interface ProviderMeta {
  name: string;
  icon: string;
  color: string;
  group: ProviderGroup;
  keyPrefix: string;
  keyHint: string;
  baseURL: string;
  supportsEmbedding: boolean;
  embeddingModel?: string;
}

export const PROVIDER_INFO: Record<AIProviderName, ProviderMeta> = {
  openai: {
    name: "OpenAI",
    icon: "⚡",
    color: "border-emerald-500 bg-emerald-50",
    group: "international",
    keyPrefix: "sk-",
    keyHint: "Starts with sk-",
    baseURL: "https://api.openai.com/v1",
    supportsEmbedding: true,
    embeddingModel: "text-embedding-3-large",
  },
  anthropic: {
    name: "Anthropic (Claude)",
    icon: "🧠",
    color: "border-orange-500 bg-orange-50",
    group: "international",
    keyPrefix: "sk-ant-",
    keyHint: "Starts with sk-ant-",
    baseURL: "https://api.anthropic.com",
    supportsEmbedding: false,
  },
  google: {
    name: "Google (Gemini)",
    icon: "✨",
    color: "border-blue-500 bg-blue-50",
    group: "international",
    keyPrefix: "AIza",
    keyHint: "Starts with AIza",
    baseURL: "https://generativelanguage.googleapis.com",
    supportsEmbedding: true,
    embeddingModel: "gemini-embedding-2-preview",
  },
  xai: {
    name: "xAI (Grok)",
    icon: "𝕏",
    color: "border-slate-700 bg-slate-50",
    group: "international",
    keyPrefix: "xai-",
    keyHint: "Starts with xai-",
    baseURL: "https://api.x.ai/v1",
    supportsEmbedding: true,
    embeddingModel: "grok-2-embedding",
  },
  mistral: {
    name: "Mistral AI",
    icon: "🌀",
    color: "border-sky-500 bg-sky-50",
    group: "international",
    keyPrefix: "",
    keyHint: "From Mistral console",
    baseURL: "https://api.mistral.ai/v1",
    supportsEmbedding: true,
    embeddingModel: "mistral-embed",
  },
  groq: {
    name: "Groq",
    icon: "⚙️",
    color: "border-purple-500 bg-purple-50",
    group: "international",
    keyPrefix: "gsk_",
    keyHint: "Starts with gsk_",
    baseURL: "https://api.groq.com/openai/v1",
    supportsEmbedding: false,
  },
  // OpenRouter is a meta-provider — one API key gives access to 400+ models
  // from OpenAI, Anthropic, Google, Meta, DeepSeek, Qwen, etc. through a
  // single OpenAI-compatible endpoint. The model id format is `vendor/model`
  // (e.g. `openai/gpt-4o`, `anthropic/claude-sonnet-4.6`). Users typically
  // pick a curated favourite from the dropdown, or paste any slug into the
  // custom-model-ID input on the settings page.
  openrouter: {
    name: "OpenRouter",
    icon: "🛣️",
    color: "border-fuchsia-500 bg-fuchsia-50",
    group: "international",
    keyPrefix: "sk-or-",
    keyHint: "Starts with sk-or-",
    baseURL: "https://openrouter.ai/api/v1",
    supportsEmbedding: false,
  },
  deepseek: {
    name: "DeepSeek",
    icon: "🐋",
    color: "border-cyan-500 bg-cyan-50",
    group: "china",
    keyPrefix: "sk-",
    keyHint: "From DeepSeek platform",
    baseURL: "https://api.deepseek.com",
    supportsEmbedding: false,
  },
  qwen: {
    name: "Qwen (通义千问)",
    icon: "🔮",
    color: "border-violet-500 bg-violet-50",
    group: "china",
    keyPrefix: "sk-",
    keyHint: "From DashScope console",
    baseURL: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    supportsEmbedding: true,
    embeddingModel: "text-embedding-v3",
  },
  zhipu: {
    name: "Zhipu (智谱 GLM)",
    icon: "🧩",
    color: "border-teal-500 bg-teal-50",
    group: "china",
    keyPrefix: "",
    keyHint: "From Zhipu AI open platform",
    baseURL: "https://open.bigmodel.cn/api/paas/v4",
    supportsEmbedding: true,
    embeddingModel: "embedding-3",
  },
  moonshot: {
    name: "Moonshot (Kimi)",
    icon: "🌙",
    color: "border-indigo-500 bg-indigo-50",
    group: "china",
    keyPrefix: "sk-",
    keyHint: "From Moonshot platform",
    baseURL: "https://api.moonshot.cn/v1",
    supportsEmbedding: false,
  },
  minimax: {
    name: "MiniMax",
    icon: "🤖",
    color: "border-rose-500 bg-rose-50",
    group: "china",
    keyPrefix: "",
    keyHint: "From MiniMax platform",
    baseURL: "https://api.minimax.chat/v1",
    supportsEmbedding: true,
    embeddingModel: "embo-01",
  },
  yi: {
    name: "Yi (零一万物)",
    icon: "🦊",
    color: "border-amber-500 bg-amber-50",
    group: "china",
    keyPrefix: "",
    keyHint: "From Yi platform",
    baseURL: "https://api.lingyiwanwu.com/v1",
    supportsEmbedding: false,
  },
  baichuan: {
    name: "Baichuan (百川)",
    icon: "🏔️",
    color: "border-lime-600 bg-lime-50",
    group: "china",
    keyPrefix: "",
    keyHint: "From Baichuan platform",
    baseURL: "https://api.baichuan-ai.com/v1",
    supportsEmbedding: true,
    embeddingModel: "Baichuan-Text-Embedding",
  },
};

export const DEFAULT_MODELS: Record<AIProviderName, string> = {
  openai: "gpt-4.1",
  anthropic: "claude-sonnet-4-6",
  google: "gemini-2.5-flash",
  xai: "grok-4.1-fast",
  mistral: "mistral-large-latest",
  groq: "llama-3.3-70b-versatile",
  openrouter: "openai/gpt-4o",
  deepseek: "deepseek-chat",
  qwen: "qwen3-max",
  zhipu: "glm-4-plus",
  moonshot: "moonshot-v1-128k",
  minimax: "MiniMax-Text-01",
  yi: "yi-large",
  baichuan: "Baichuan4",
};

export const PROVIDER_MODELS: Record<AIProviderName, { id: string; label: string }[]> = {
  openai: [
    { id: "gpt-4.1", label: "GPT-4.1" },
    { id: "gpt-4.1-mini", label: "GPT-4.1 Mini" },
    { id: "gpt-4.1-nano", label: "GPT-4.1 Nano" },
    { id: "gpt-4o", label: "GPT-4o" },
    { id: "gpt-4o-mini", label: "GPT-4o Mini" },
    { id: "o3", label: "o3 (Reasoning)" },
    { id: "o3-pro", label: "o3 Pro (Extended Reasoning)" },
    { id: "o3-mini", label: "o3 Mini" },
    { id: "o4-mini", label: "o4 Mini (Reasoning)" },
  ],
  anthropic: [
    { id: "claude-opus-4-7", label: "Claude Opus 4.7" },
    { id: "claude-sonnet-4-6", label: "Claude Sonnet 4.6" },
    { id: "claude-haiku-4-5-20251001", label: "Claude Haiku 4.5" },
    { id: "claude-sonnet-4-20250514", label: "Claude Sonnet 4" },
    { id: "claude-3-7-sonnet-20250219", label: "Claude 3.7 Sonnet" },
    { id: "claude-3-5-haiku-20241022", label: "Claude 3.5 Haiku" },
  ],
  google: [
    { id: "gemini-3.1-pro-preview", label: "Gemini 3.1 Pro (Preview)" },
    { id: "gemini-3.1-flash-preview", label: "Gemini 3.1 Flash (Preview)" },
    { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
    { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
    { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite" },
    { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash" },
    { id: "gemini-2.0-pro", label: "Gemini 2.0 Pro" },
  ],
  xai: [
    { id: "grok-4.20", label: "Grok 4.20" },
    { id: "grok-4.1-fast", label: "Grok 4.1 Fast" },
    { id: "grok-3", label: "Grok 3" },
    { id: "grok-3-mini", label: "Grok 3 Mini" },
    { id: "grok-2", label: "Grok 2" },
  ],
  mistral: [
    { id: "mistral-large-latest", label: "Mistral Large 3" },
    { id: "mistral-small-latest", label: "Mistral Small" },
    { id: "pixtral-large-latest", label: "Pixtral Large (Vision)" },
    { id: "codestral-latest", label: "Codestral (Code)" },
  ],
  groq: [
    { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B" },
    { id: "llama-3.3-70b-specdec", label: "Llama 3.3 70B SpecDec" },
    { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B (Fast)" },
    { id: "deepseek-r1-distill-llama-70b", label: "DeepSeek R1 Distill 70B" },
    { id: "deepseek-r1-distill-qwen-32b", label: "DeepSeek R1 Distill Qwen 32B" },
    { id: "qwen-qwq-32b", label: "Qwen QWQ 32B" },
    { id: "gemma2-9b-it", label: "Gemma 2 9B" },
    { id: "mixtral-8x7b-32768", label: "Mixtral 8x7B" },
  ],
  // OpenRouter curated picks. The full catalogue is 400+ models — users
  // who need something not listed here can paste any OpenRouter slug
  // into the "Custom model ID" field on the settings page (saved into
  // ai_model_preference verbatim and forwarded as-is to the API).
  openrouter: [
    // OpenAI
    { id: "openai/gpt-4o", label: "OpenAI · GPT-4o" },
    { id: "openai/gpt-4o-mini", label: "OpenAI · GPT-4o Mini" },
    { id: "openai/gpt-4.1", label: "OpenAI · GPT-4.1" },
    { id: "openai/gpt-4.1-mini", label: "OpenAI · GPT-4.1 Mini" },
    { id: "openai/o3", label: "OpenAI · o3 (Reasoning)" },
    { id: "openai/o3-mini", label: "OpenAI · o3 Mini" },
    { id: "openai/o4-mini", label: "OpenAI · o4 Mini" },
    // Anthropic
    { id: "anthropic/claude-opus-4", label: "Anthropic · Claude Opus 4" },
    { id: "anthropic/claude-sonnet-4", label: "Anthropic · Claude Sonnet 4" },
    { id: "anthropic/claude-3.7-sonnet", label: "Anthropic · Claude 3.7 Sonnet" },
    { id: "anthropic/claude-3.5-haiku", label: "Anthropic · Claude 3.5 Haiku" },
    // Google
    { id: "google/gemini-2.5-pro", label: "Google · Gemini 2.5 Pro" },
    { id: "google/gemini-2.5-flash", label: "Google · Gemini 2.5 Flash" },
    { id: "google/gemini-2.0-flash-001", label: "Google · Gemini 2.0 Flash" },
    // xAI
    { id: "x-ai/grok-4", label: "xAI · Grok 4" },
    { id: "x-ai/grok-3-beta", label: "xAI · Grok 3 Beta" },
    // Meta / Llama
    { id: "meta-llama/llama-3.3-70b-instruct", label: "Meta · Llama 3.3 70B" },
    { id: "meta-llama/llama-4-maverick", label: "Meta · Llama 4 Maverick" },
    { id: "meta-llama/llama-4-scout", label: "Meta · Llama 4 Scout" },
    // DeepSeek
    { id: "deepseek/deepseek-chat", label: "DeepSeek · V3" },
    { id: "deepseek/deepseek-r1", label: "DeepSeek · R1 (Reasoning)" },
    // Qwen
    { id: "qwen/qwen3-max", label: "Qwen · Qwen3 Max" },
    { id: "qwen/qwen-2.5-72b-instruct", label: "Qwen · 2.5 72B" },
    // Mistral
    { id: "mistralai/mistral-large-2411", label: "Mistral · Large" },
    { id: "mistralai/codestral-2501", label: "Mistral · Codestral (Code)" },
    // Moonshot / Kimi
    { id: "moonshotai/kimi-k2", label: "Moonshot · Kimi K2" },
    // Z.ai / GLM
    { id: "z-ai/glm-4.6", label: "Zhipu · GLM 4.6" },
    // Free tier (good for testing)
    { id: "meta-llama/llama-3.1-8b-instruct:free", label: "Llama 3.1 8B (Free)" },
  ],
  deepseek: [
    { id: "deepseek-chat", label: "DeepSeek V3.2" },
    { id: "deepseek-reasoner", label: "DeepSeek R1 (Reasoning)" },
  ],
  qwen: [
    { id: "qwen3-max", label: "Qwen3 Max" },
    { id: "qwen3-max-thinking", label: "Qwen3 Max Thinking" },
    { id: "qwen-plus", label: "Qwen Plus" },
    { id: "qwen-turbo", label: "Qwen Turbo" },
    { id: "qwen-long", label: "Qwen Long (1M context)" },
  ],
  zhipu: [
    { id: "glm-4-plus", label: "GLM-4 Plus" },
    { id: "glm-4-air", label: "GLM-4 Air" },
    { id: "glm-4-flash", label: "GLM-4 Flash (Free)" },
    { id: "glm-4-long", label: "GLM-4 Long (1M context)" },
  ],
  moonshot: [
    { id: "moonshot-v1-128k", label: "Moonshot v1 128K" },
    { id: "moonshot-v1-32k", label: "Moonshot v1 32K" },
    { id: "moonshot-v1-8k", label: "Moonshot v1 8K" },
  ],
  minimax: [
    { id: "MiniMax-Text-01", label: "MiniMax Text 01" },
    { id: "abab6.5s-chat", label: "ABAB 6.5s Chat" },
  ],
  yi: [
    { id: "yi-large", label: "Yi Large" },
    { id: "yi-medium", label: "Yi Medium" },
    { id: "yi-spark", label: "Yi Spark" },
  ],
  baichuan: [
    { id: "Baichuan4", label: "Baichuan 4" },
    { id: "Baichuan3-Turbo", label: "Baichuan 3 Turbo" },
  ],
};

export const ALL_PROVIDERS = Object.keys(PROVIDER_INFO) as AIProviderName[];

export function isOpenAICompatible(provider: AIProviderName): boolean {
  return !["anthropic", "google"].includes(provider);
}
