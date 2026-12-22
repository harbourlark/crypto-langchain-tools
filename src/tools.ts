import { tool } from "@langchain/core/tools";
import { z } from "zod";
import {
  computeOrderBookImbalance,
  rankHyperliquidFundingExtremes,
  summariseCandles,
  summariseCrossExchangeSpread,
} from "./analytics.js";
import { fetchCandles } from "./candles.js";
import { inspectBase, searchMarkets } from "./markets.js";
import { fetchExchangeOrderBook, fetchHyperliquidPerps } from "./orderbook.js";
import { placeLimitOrder, type PlaceLimitOrderOptions } from "./orders.js";
import { bookToTicker, fetchTicker } from "./ticker.js";
import { ALL_EXCHANGES, INTERVALS, type ExchangeId, type ExchangeTicker } from "./types.js";
import { dedupeExchanges, normalizeCoins, validateSymbol } from "./validation.js";

const exchangeSchema = z.enum(ALL_EXCHANGES);

const symbolSchema = z
  .string()
  .min(1)
  .describe("Base asset, for example BTC, ETH or SOL. Quote suffixes such as USDT or -PERP are stripped.");

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export interface TickerToolOptions {
  /** Default exchanges queried when the caller omits exchanges. Defaults to all 10. */
  exchanges?: readonly ExchangeId[];
}

export interface MarketsToolOptions {
  /** Default exchanges queried when the caller omits exchanges. Defaults to all 10. */
  exchanges?: readonly ExchangeId[];
  /** Per-exchange timeout in milliseconds for market catalogue fetches. Defaults to 12000. */
  timeoutMs?: number;
}

export function createTickerTool(options: TickerToolOptions = {}) {
  const defaultExchanges = dedupeExchanges(options.exchanges);
  return tool(
    async ({ symbol, exchanges }) => {
      const cleanSymbol = validateSymbol(symbol);
      const targets = dedupeExchanges(exchanges, defaultExchanges);
      const settled = await Promise.allSettled(targets.map((ex) => fetchTicker(ex, cleanSymbol)));
      const tickers: ExchangeTicker[] = [];
      const errors: { exchange: ExchangeId; message: string }[] = [];
      settled.forEach((s, i) => {
        const exchange = targets[i];
        if (!exchange) return;
        if (s.status === "fulfilled") tickers.push(s.value);
        else errors.push({ exchange, message: errorMessage(s.reason) });
      });
      return JSON.stringify({ symbol: cleanSymbol, tickers, errors });
    },
    {
      name: "get_crypto_ticker",
      description:
        "Live best bid, best ask, mid price and spread (bps) for a crypto asset across Hyperliquid, Binance, Bybit, OKX, Bitget, KuCoin, Gate.io, Coinbase, Kraken and HTX.",
      schema: z.object({
        symbol: symbolSchema,
        exchanges: z.array(exchangeSchema).optional().describe("Subset of exchanges. Defaults to all 10."),
      }),
    },
  );
}

export function createOrderBookTool() {
  return tool(
    async ({ exchange, symbol, depth }) => {
      const cleanSymbol = validateSymbol(symbol);
      const book = await fetchExchangeOrderBook(exchange, cleanSymbol, depth);
      const ticker = bookToTicker(book);
      return JSON.stringify({
        exchange,
        market: book.market,
        midPrice: ticker.midPrice,
        spreadBps: ticker.spreadBps,
        bids: book.bids.slice(0, depth),
        asks: book.asks.slice(0, depth),
        latencyMs: book.latencyMs,
      });
    },
    {
      name: "get_crypto_orderbook",
      description: "Live L2 order book (bids, asks, mid and spread) for one asset on one of 10 exchanges.",
      schema: z.object({
        exchange: exchangeSchema,
        symbol: symbolSchema,
        depth: z.number().int().min(1).max(50).default(10).describe("Levels per side to return."),
      }),
    },
  );
}

export function createCandlesTool() {
  return tool(
    async ({ exchange, symbol, interval, limit }) => {
      const cleanSymbol = validateSymbol(symbol);
      const candles = await fetchCandles({ exchange, symbol: cleanSymbol, interval, limit });
      return JSON.stringify({ exchange, symbol: cleanSymbol, interval, candles });
    },
    {
      name: "get_crypto_candles",
      description: "Live OHLCV candles for one asset on one of 10 exchanges.",
      schema: z.object({
        exchange: exchangeSchema,
        symbol: symbolSchema,
        interval: z.enum(INTERVALS).default("1h"),
        limit: z.number().int().min(1).max(200).default(24),
      }),
    },
  );
}

export function createMarketsTool(options: MarketsToolOptions = {}) {
  const defaultExchanges = dedupeExchanges(options.exchanges);
  return tool(
    async ({ base, query, exchanges, limit }) => {
      const targetExchanges = dedupeExchanges(exchanges, defaultExchanges);
      const fetchOpts = { exchanges: targetExchanges, timeoutMs: options.timeoutMs };
      const result = base
        ? await inspectBase(validateSymbol(base, "base"), fetchOpts)
        : await searchMarkets(query ?? "", { ...fetchOpts, limit });
      return JSON.stringify({ ...result, markets: result.markets.slice(0, limit) });
    },
    {
      name: "get_crypto_markets",
      description:
        "Live market and instrument lookup (symbol, status, tick size, step size, minimum size, max leverage) across 10 exchanges. Use base for one primary market per exchange, or query for a free-text search.",
      schema: z.object({
        base: z.string().optional().describe("Base asset to inspect, for example BTC."),
        query: z.string().optional().describe("Free-text symbol search, used when base is not set."),
        exchanges: z.array(exchangeSchema).optional(),
        limit: z.number().int().min(1).max(100).default(20),
      }),
    },
  );
}

export function createHyperliquidFundingTool() {
  return tool(
    async ({ coins, limit }) => {
      const cleaned = normalizeCoins(coins);
      return JSON.stringify({ perps: await fetchHyperliquidPerps(cleaned, limit) });
    },
    {
      name: "get_hyperliquid_funding",
      description:
        "Live Hyperliquid perpetual funding rates (hourly and annualised), open interest, mark, oracle and mid prices, sorted by 24h notional volume.",
      schema: z.object({
        coins: z.array(z.string()).optional().describe('Coins to include, for example ["BTC", "ETH"]. Defaults to the top markets.'),
        limit: z.number().int().min(1).max(100).default(15),
      }),
    },
  );
}

export function createOrderBookImbalanceTool() {
  return tool(
    async ({ exchange, symbol, levels }) => {
      const cleanSymbol = validateSymbol(symbol);
      const book = await fetchExchangeOrderBook(exchange, cleanSymbol, levels);
      return JSON.stringify(computeOrderBookImbalance(book, levels));
    },
    {
      name: "analyse_crypto_orderbook_imbalance",
      description:
        "Compute live top-of-book bid/ask notional volume, signed imbalance and directional bias for one asset on one of 10 exchanges.",
      schema: z.object({
        exchange: exchangeSchema,
        symbol: symbolSchema,
        levels: z.number().int().min(1).max(50).default(10).describe("Order book levels per side to aggregate."),
      }),
    },
  );
}

export function createCrossExchangeSpreadTool(options: TickerToolOptions = {}) {
  const defaultExchanges = dedupeExchanges(options.exchanges);
  return tool(
    async ({ symbol, exchanges }) => {
      const cleanSymbol = validateSymbol(symbol);
      const targets = dedupeExchanges(exchanges, defaultExchanges);
      const settled = await Promise.allSettled(targets.map((ex) => fetchTicker(ex, cleanSymbol)));
      const tickers: ExchangeTicker[] = [];
      const errors: { exchange: ExchangeId; message: string }[] = [];
      settled.forEach((s, i) => {
        const exchange = targets[i];
        if (!exchange) return;
        if (s.status === "fulfilled") tickers.push(s.value);
        else errors.push({ exchange, message: errorMessage(s.reason) });
      });
      if (tickers.length === 0) {
        return JSON.stringify({ symbol: cleanSymbol, summary: null, errors });
      }
      return JSON.stringify({
        symbol: cleanSymbol,
        summary: summariseCrossExchangeSpread(cleanSymbol, tickers),
        errors,
      });
    },
    {
      name: "analyse_cross_exchange_spread",
      description:
        "Summarise live cross-exchange price dispersion, lowest ask, highest bid, crossed spread and tightest/widest venue spreads across up to 10 exchanges.",
      schema: z.object({
        symbol: symbolSchema,
        exchanges: z.array(exchangeSchema).optional().describe("Subset of exchanges. Defaults to all 10."),
      }),
    },
  );
}

export function createHyperliquidFundingExtremesTool() {
  return tool(
    async ({ universeLimit, topN }) => {
      const perps = await fetchHyperliquidPerps(undefined, universeLimit);
      return JSON.stringify(rankHyperliquidFundingExtremes(perps, topN));
    },
    {
      name: "analyse_hyperliquid_funding_extremes",
      description:
        "Rank the highest positive and most negative live Hyperliquid perpetual funding rates across the top volume markets.",
      schema: z.object({
        universeLimit: z.number().int().min(5).max(100).default(40).describe("Top-volume Hyperliquid perps to scan."),
        topN: z.number().int().min(1).max(20).default(5).describe("Number of extremes to return on each side."),
      }),
    },
  );
}

export function createCandleSummaryTool() {
  return tool(
    async ({ exchange, symbol, interval, limit }) => {
      const cleanSymbol = validateSymbol(symbol);
      const candles = await fetchCandles({ exchange, symbol: cleanSymbol, interval, limit });
      return JSON.stringify(summariseCandles(candles));
    },
    {
      name: "analyse_crypto_candles",
      description:
        "Summarise live OHLCV candles with period return, VWAP, average bar range (bps) and realised volatility (bps) for one asset on one of 10 exchanges.",
      schema: z.object({
        exchange: exchangeSchema,
        symbol: symbolSchema,
        interval: z.enum(INTERVALS).default("1h"),
        limit: z.number().int().min(2).max(200).default(24),
      }),
    },
  );
}

export function createLimitOrderTool(options: PlaceLimitOrderOptions = {}) {
  return tool(
    async (input) => JSON.stringify(await placeLimitOrder(input, options)),
    {
      name: "prepare_or_place_limit_order",
      description:
        "Validates a limit order against the live mid price and a USD notional cap. With dryRun true (the default) it returns the typed SDK request without sending it. With dryRun false and credentials configured it submits the order via the Siebly SDK.",
      schema: z.object({
        exchange: exchangeSchema,
        symbol: symbolSchema,
        side: z.enum(["buy", "sell"]),
        size: z.number().positive().describe("Order size in base asset units."),
        price: z.number().positive().describe("Limit price in quote units."),
        dryRun: z.boolean().default(true),
      }),
    },
  );
}

export interface CryptoLangChainToolsOptions extends PlaceLimitOrderOptions {
  /** Include prepare_or_place_limit_order. Defaults to true (it still defaults to dry run). */
  includeOrderTool?: boolean;
  /** Include the 4 market analytics tools (order book imbalance, cross-exchange spread, Hyperliquid funding extremes, candle summary). Defaults to true. */
  includeAnalyticsTools?: boolean;
  /** Default exchanges queried by ticker, spread and markets tools when omitted. Defaults to all 10. */
  exchanges?: readonly ExchangeId[];
  /** Per-exchange timeout in milliseconds for market catalogue fetches. Defaults to 12000. */
  timeoutMs?: number;
}

/** Creates the full LangChain toolset, ready for bindTools() or a LangGraph agent. */
export function createCryptoLangChainTools(options: CryptoLangChainToolsOptions = {}) {
  const coreTools = [
    createTickerTool({ exchanges: options.exchanges }),
    createOrderBookTool(),
    createCandlesTool(),
    createMarketsTool({ exchanges: options.exchanges, timeoutMs: options.timeoutMs }),
    createHyperliquidFundingTool(),
  ];
  const analyticsTools =
    options.includeAnalyticsTools !== false
      ? [
          createOrderBookImbalanceTool(),
          createCrossExchangeSpreadTool({ exchanges: options.exchanges }),
          createHyperliquidFundingExtremesTool(),
          createCandleSummaryTool(),
        ]
      : [];
  const orderTools = options.includeOrderTool !== false ? [createLimitOrderTool(options)] : [];
  return [...coreTools, ...analyticsTools, ...orderTools];
}
