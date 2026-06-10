// Verify slugs at https://openrouter.ai/models before deploying.
// As of 2026-06-08: only x-ai/grok-4.3 is active — all earlier Grok slugs deprecated.
// To reduce cost on mechanical phases, swap build/ship/default back to google/gemini-2.5-flash.
export const MODEL_MAP: Record<string, string> = {
  // Reasoning-heavy phases → Grok 4.3 (1M ctx, strong instruction following)
  briefing:     "x-ai/grok-4.3",
  techbriefing: "x-ai/grok-4.3",
  design:       "x-ai/grok-4.3",

  // Execution + general chat → Grok 4.3 (only active xAI model on OpenRouter)
  // Cost-saving alternative: "google/gemini-2.5-flash"
  build:   "x-ai/grok-4.3",
  ship:    "x-ai/grok-4.3",
  default: "x-ai/grok-4.3",
};

export function getModel(phase?: string): string {
  if (!phase) return MODEL_MAP.default;
  return MODEL_MAP[phase] ?? MODEL_MAP.default;
}
