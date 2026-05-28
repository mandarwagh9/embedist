// Per-model pricing in USD per 1M tokens (input, output). Values are the
// public list prices as of the v0.39.0 release. Anyone running on a custom
// endpoint or a model not listed here sees token counts without a $ figure
// rather than a misleading number.
//
// Keep this list trimmed to the models Embedist actually exposes in
// Settings → AI Providers. Adding obscure models to the table is harmless
// but bloats the bundle a little.

export interface ModelPricing {
  /** USD per 1M input tokens */
  input: number;
  /** USD per 1M output tokens */
  output: number;
}

const PRICING: Record<string, ModelPricing> = {
  // OpenAI
  'gpt-4o': { input: 2.50, output: 10.00 },
  'gpt-4o-mini': { input: 0.15, output: 0.60 },
  'gpt-4.1': { input: 2.00, output: 8.00 },
  'gpt-4.1-mini': { input: 0.40, output: 1.60 },
  'gpt-4.1-nano': { input: 0.10, output: 0.40 },
  'o1': { input: 15.00, output: 60.00 },
  'o1-mini': { input: 3.00, output: 12.00 },
  'o3-mini': { input: 1.10, output: 4.40 },

  // Anthropic
  'claude-3-5-sonnet-20241014': { input: 3.00, output: 15.00 },
  'claude-3-5-sonnet-latest': { input: 3.00, output: 15.00 },
  'claude-3-5-haiku-20241022': { input: 0.80, output: 4.00 },
  'claude-3-5-haiku-latest': { input: 0.80, output: 4.00 },
  'claude-3-opus-20240229': { input: 15.00, output: 75.00 },
  'claude-sonnet-4-5': { input: 3.00, output: 15.00 },
  'claude-opus-4-5': { input: 15.00, output: 75.00 },

  // DeepSeek
  'deepseek-chat': { input: 0.27, output: 1.10 },
  'deepseek-reasoner': { input: 0.55, output: 2.19 },

  // Google
  'gemini-2.0-flash': { input: 0.10, output: 0.40 },
  'gemini-2.0-flash-lite': { input: 0.075, output: 0.30 },
  'gemini-1.5-pro': { input: 1.25, output: 5.00 },
  'gemini-1.5-flash': { input: 0.075, output: 0.30 },

  // Ollama and other local models are $0 by definition.
  'llama3.2': { input: 0, output: 0 },
  'llama3.3': { input: 0, output: 0 },
  'qwen2.5-coder': { input: 0, output: 0 },
};

export function getModelPricing(model: string | undefined | null): ModelPricing | null {
  if (!model) return null;
  return PRICING[model] ?? PRICING[model.toLowerCase()] ?? null;
}

export function estimateCostUSD(
  model: string | undefined | null,
  promptTokens: number,
  completionTokens: number
): number | null {
  const price = getModelPricing(model);
  if (!price) return null;
  return (promptTokens * price.input + completionTokens * price.output) / 1_000_000;
}

/** Format USD with adaptive precision so $0.0003 doesn't render as $0.00. */
export function formatUSD(cost: number): string {
  if (cost === 0) return '$0';
  if (cost < 0.0001) return '<$0.0001';
  if (cost < 0.01) return `$${cost.toFixed(4)}`;
  if (cost < 1) return `$${cost.toFixed(3)}`;
  return `$${cost.toFixed(2)}`;
}

/** Compact integer formatter — 1234567 → "1.23M", 12345 → "12.3K". */
export function formatTokens(n: number): string {
  if (n < 1000) return n.toString();
  if (n < 1_000_000) return `${(n / 1000).toFixed(1)}K`;
  return `${(n / 1_000_000).toFixed(2)}M`;
}
