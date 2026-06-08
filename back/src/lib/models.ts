// Verify all slugs at https://openrouter.ai/models before deploying —
// OpenRouter slug format is "vendor/model-name" and changes without notice.
export const MODEL_MAP: Record<string, string> = {
  briefing: "anthropic/claude-opus-4-5",
  design:   "anthropic/claude-opus-4-5",
  build:    "anthropic/claude-opus-4-5",
  ship:     "anthropic/claude-opus-4-5",
  default:  "anthropic/claude-opus-4-5",
};

export function getModel(phase?: string): string {
  if (!phase) return MODEL_MAP.default;
  return MODEL_MAP[phase] ?? MODEL_MAP.default;
}
