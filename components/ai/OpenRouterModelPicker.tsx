"use client";

import { useMemo, useState } from "react";
import { Check, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

// Inline (non-popover) search-and-pick component for OpenRouter's curated
// model list. We deliberately avoid the shadcn `<Select>` here because:
//   - 28+ rows + Radix's "scroll-to-selected" behaviour produces a
//     dropdown whose top items are unreachable (issue #1815 on shadcn-ui).
//   - Long single-column dropdowns are bad UX even when scrolling works
//     properly. A search box gets the user to "claude" or "gemini" in
//     two keystrokes.
//
// The component is fully controlled — `value` is the OpenRouter slug
// (e.g. `openai/gpt-4o`) and `onChange` is called with that exact slug.
// We do not re-export the AI settings page's "custom model id" toggle
// here; that lives next to this picker so power-users can paste any slug.
//
// We render results grouped by vendor (the part before `/` in the slug)
// because OpenRouter's catalogue has clear vendor boundaries and users
// almost always know which vendor they want first.

export interface OpenRouterModel {
  id: string;
  label: string;
}

interface Props {
  value: string;
  onChange: (id: string) => void;
  models: OpenRouterModel[];
}

function vendorOf(id: string): string {
  const slash = id.indexOf("/");
  return slash > 0 ? id.slice(0, slash) : "other";
}

// Pretty-print the vendor key so headers read "OpenAI" instead of "openai".
const VENDOR_DISPLAY: Record<string, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  google: "Google",
  "x-ai": "xAI",
  "meta-llama": "Meta · Llama",
  deepseek: "DeepSeek",
  qwen: "Qwen",
  mistralai: "Mistral",
  moonshotai: "Moonshot",
  "z-ai": "Zhipu",
};

function vendorLabel(key: string): string {
  return VENDOR_DISPLAY[key] ?? key;
}

export function OpenRouterModelPicker({ value, onChange, models }: Props) {
  const [query, setQuery] = useState("");

  // Filtered + grouped result set, recomputed only when the query
  // or the model list changes. The match is case-insensitive against
  // both the slug and the human label so users can search either
  // ("gpt-4o" or "GPT-4o" or "openai gpt").
  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? models.filter(
          (m) =>
            m.id.toLowerCase().includes(q) ||
            m.label.toLowerCase().includes(q)
        )
      : models;

    const buckets = new Map<string, OpenRouterModel[]>();
    for (const m of filtered) {
      const v = vendorOf(m.id);
      const bucket = buckets.get(v);
      if (bucket) bucket.push(m);
      else buckets.set(v, [m]);
    }
    return Array.from(buckets.entries());
  }, [query, models]);

  const totalShown = grouped.reduce((s, [, items]) => s + items.length, 0);

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search OpenRouter models — e.g. claude, gemini, gpt-4o…"
          className="pl-9 h-9 text-sm"
        />
      </div>

      <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white">
        {totalShown === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-slate-400">
            No matches in the curated list. Use{" "}
            <span className="font-mono">Custom model ID</span> for any
            OpenRouter slug.
          </div>
        ) : (
          grouped.map(([vendor, items]) => (
            <div key={vendor} className="py-1">
              <div className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {vendorLabel(vendor)}
              </div>
              {items.map((m) => {
                const selected = m.id === value;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChange(m.id)}
                    className={cn(
                      "flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors",
                      selected
                        ? "bg-indigo-50 text-indigo-800"
                        : "hover:bg-slate-50 text-slate-700"
                    )}
                  >
                    <span className="flex flex-col min-w-0 mr-2">
                      <span className="font-medium truncate">{m.label}</span>
                      <span className="font-mono text-[10px] text-slate-400 truncate">
                        {m.id}
                      </span>
                    </span>
                    {selected && (
                      <Check className="h-3.5 w-3.5 flex-shrink-0 text-indigo-600" />
                    )}
                  </button>
                );
              })}
            </div>
          ))
        )}
      </div>

      <p className="text-[11px] text-slate-400">
        {totalShown} of {models.length} curated models. Need something else? Switch to{" "}
        <span className="font-mono">Custom model ID</span> and paste any
        slug from{" "}
        <a
          href="https://openrouter.ai/models"
          target="_blank"
          rel="noopener noreferrer"
          className="text-indigo-600 hover:underline"
        >
          openrouter.ai/models
        </a>
        .
      </p>
    </div>
  );
}
