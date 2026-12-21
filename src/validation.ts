import { ALL_EXCHANGES, type ExchangeId } from "./types.js";

const SYMBOL_RE = /^[A-Za-z0-9._:/-]{1,32}$/;

/** Trims and validates a crypto symbol or base asset string. */
export function validateSymbol(raw: string, field = "symbol"): string {
  const trimmed = raw.trim();
  if (!trimmed || !SYMBOL_RE.test(trimmed)) {
    throw new Error(
      `Invalid ${field}: "${raw}". Expected a non-empty asset symbol such as BTC, ETH or BTC-PERP.`,
    );
  }
  return trimmed;
}

/** Validates that a numeric value is finite and strictly greater than zero. */
export function validatePositiveNumber(value: number, field: string): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Invalid ${field}: must be a finite positive number.`);
  }
  return value;
}

/** Deduplicates a list of exchanges while preserving order; defaults to ALL_EXCHANGES when empty. */
export function dedupeExchanges(
  exchanges?: readonly ExchangeId[],
  fallback: readonly ExchangeId[] = ALL_EXCHANGES,
): ExchangeId[] {
  const source = exchanges && exchanges.length > 0 ? exchanges : fallback;
  const seen = new Set<ExchangeId>();
  const out: ExchangeId[] = [];
  for (const ex of source) {
    if (!seen.has(ex)) {
      seen.add(ex);
      out.push(ex);
    }
  }
  return out;
}

/** Normalises an optional list of Hyperliquid coin symbols (trimmed, uppercase, deduplicated). */
export function normalizeCoins(coins?: readonly string[]): string[] | undefined {
  if (!coins || coins.length === 0) return undefined;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const coin of coins) {
    const cleaned = validateSymbol(coin, "coin").toUpperCase();
    if (!seen.has(cleaned)) {
      seen.add(cleaned);
      out.push(cleaned);
    }
  }
  return out.length > 0 ? out : undefined;
}
