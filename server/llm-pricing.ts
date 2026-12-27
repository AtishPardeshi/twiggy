/**
 * Published list prices in USD per million tokens, used only to estimate what a chat turn cost.
 * Prices change: set LLM_PRICE_INPUT_PER_M and LLM_PRICE_OUTPUT_PER_M to override them for the configured model.
 */
interface Price {
  input: number;
  output: number;
  cachedInput?: number;
}

const PRICES: Record<string, Price> = {
  // console.groq.com/docs/model/openai/gpt-oss-120b, checked December 2026
  'groq/openai/gpt-oss-120b': { input: 0.33, cachedInput: 0.17, output: 0.71 },
  // aistudio.google.com/docs/pricing, checked December 2026
  'gemini/gemini-3.5-flash-lite': { input: 0.3, output: 2.5 },
  'gemini/gemini-2.5-flash-lite': { input: 0.1, output: 0.4 },
};

export interface TokenCounts {
  input: number;
  /** The part of `input` that was served from the provider's prompt cache. */
  cachedInput: number;
  /** Includes reasoning tokens, which are billed as output. */
  output: number;
}

function envPrice(name: string): number | null {
  const n = Number(process.env[name]);
  return process.env[name] && Number.isFinite(n) && n >= 0 ? n : null;
}

/** Null when the price of this model is not known: an unknown cost must not look like a small one. */
export function estimateCostUsd(provider: string, model: string, tokens: TokenCounts): number | null {
  const [input, output] = [envPrice('LLM_PRICE_INPUT_PER_M'), envPrice('LLM_PRICE_OUTPUT_PER_M')];
  const price: Price | undefined = input !== null && output !== null ? { input, output } : PRICES[`${provider}/${model}`];
  if (!price) return null;
  const cached = Math.min(tokens.cachedInput, tokens.input);
  return ((tokens.input - cached) * price.input + cached * (price.cachedInput ?? price.input) + tokens.output * price.output) / 1_000_000;
}
