import {
  ALL_EXCHANGES,
  clearClientCache,
  createCandlesTool,
  createCandleSummaryTool,
  createCrossExchangeSpreadTool,
  createCryptoLangChainTools,
  createHyperliquidFundingExtremesTool,
  createHyperliquidFundingTool,
  createOrderBookImbalanceTool,
  createLimitOrderTool,
  createMarketsTool,
  createOrderBookTool,
  createTickerTool,
  dedupeExchanges,
  getHtxFuturesClient,
  getPublicClient,
  normalizeCoins,
  publicClientCacheSize,
  validatePositiveNumber,
  validateSymbol,
} from "../index.js";

let failures = 0;
let passed = 0;

function check(label: string, ok: boolean, detail: string) {
  if (ok) {
    passed++;
  } else {
    failures++;
  }
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}: ${detail}`);
}

// 1. Client cache reuse and reset
clearClientCache();
const hl1 = getPublicClient("hyperliquid");
const hl2 = getPublicClient("hyperliquid");
const htxF1 = getHtxFuturesClient();
const htxF2 = getHtxFuturesClient();
check(
  "client cache reuse",
  hl1 === hl2 && htxF1 === htxF2 && publicClientCacheSize() === 2,
  `same instances, cache size ${publicClientCacheSize()}`,
);
clearClientCache();
check("client cache clear", publicClientCacheSize() === 0, `cache size ${publicClientCacheSize()}`);

// 2. Validation and deduplication helpers
const deduped = dedupeExchanges(["hyperliquid", "binance", "hyperliquid", "okx"]);
check(
  "dedupeExchanges",
  deduped.length === 3 && deduped.join(",") === "hyperliquid,binance,okx",
  deduped.join(","),
);
const coins = normalizeCoins([" btc ", "ETH", "btc"]);
check("normalizeCoins", coins?.join(",") === "BTC,ETH", String(coins?.join(",")));

let rejectedBadSymbol = false;
try {
  validateSymbol("BTC; rm -rf /");
} catch {
  rejectedBadSymbol = true;
}
check("validateSymbol rejects invalid input", rejectedBadSymbol, "invalid symbol threw as expected");

let rejectedNonPositive = false;
try {
  validatePositiveNumber(-1, "size");
} catch {
  rejectedNonPositive = true;
}
check("validatePositiveNumber rejects <= 0", rejectedNonPositive, "non-positive number threw as expected");

// 3. Toolset assembly and options
const fullTools = createCryptoLangChainTools();
const readOnlyTools = createCryptoLangChainTools({ includeOrderTool: false, exchanges: ["hyperliquid", "binance"] });
const coreOnlyTools = createCryptoLangChainTools({ includeAnalyticsTools: false });
check(
  "toolset assembly",
  fullTools.length === 10 && readOnlyTools.length === 9 && coreOnlyTools.length === 6,
  `full=${fullTools.length}, readOnly=${readOnlyTools.length}, coreOnly=${coreOnlyTools.length}`,
);

// 4. Live 10-exchange ticker via cached Siebly SDK clients
const ticker = JSON.parse(await createTickerTool().invoke({ symbol: "BTC" })) as {
  tickers: { exchange: string; midPrice: number; spreadBps: number }[];
  errors: { exchange: string; message: string }[];
};
check(
  "ticker BTC 10/10",
  ticker.tickers.length === ALL_EXCHANGES.length && ticker.errors.length === 0,
  `${ticker.tickers.length}/${ALL_EXCHANGES.length} exchanges (${ticker.tickers.map((t) => `${t.exchange}=${t.midPrice}`).join(", ")})`,
);

// 5. Live L2 order books across all 10 exchanges
let obOk = 0;
for (const exchange of ALL_EXCHANGES) {
  try {
    const ob = JSON.parse(await createOrderBookTool().invoke({ exchange, symbol: "BTC", depth: 5 })) as {
      bids: unknown[];
      asks: unknown[];
      midPrice: number;
    };
    if (ob.bids.length > 0 && ob.asks.length > 0 && ob.midPrice > 0) obOk++;
  } catch (err) {
    console.error(`orderbook ${exchange} error:`, err instanceof Error ? err.message : String(err));
  }
}
check("orderbook BTC 10/10", obOk === ALL_EXCHANGES.length, `${obOk}/${ALL_EXCHANGES.length} exchanges`);

// 6. Live candles across all 10 exchanges
let candleOk = 0;
for (const exchange of ALL_EXCHANGES) {
  try {
    const res = JSON.parse(
      await createCandlesTool().invoke({ exchange, symbol: "BTC", interval: "1h", limit: 5 }),
    ) as { candles: { close: number }[] };
    if (res.candles.length > 0) candleOk++;
  } catch (err) {
    console.error(`candles ${exchange} error:`, err instanceof Error ? err.message : String(err));
  }
}
check("candles BTC 10/10", candleOk === ALL_EXCHANGES.length, `${candleOk}/${ALL_EXCHANGES.length} exchanges`);

// 7. Live markets across all 10 exchanges
const markets = JSON.parse(await createMarketsTool().invoke({ base: "BTC" })) as {
  markets: { exchange: string; symbol: string }[];
  errors: unknown[];
};
check(
  "markets BTC",
  markets.markets.length === ALL_EXCHANGES.length && markets.errors.length === 0,
  `${markets.markets.length}/${ALL_EXCHANGES.length} primary markets`,
);

// 8. Live Hyperliquid perp funding
const funding = JSON.parse(await createHyperliquidFundingTool().invoke({ coins: ["BTC", "ETH", "SOL"] })) as {
  perps: { coin: string; fundingRateAnnualisedPct: number; openInterest: number; markPrice: number }[];
};
check(
  "hyperliquid funding BTC/ETH/SOL",
  funding.perps.length === 3 && funding.perps.every((p) => p.markPrice > 0),
  funding.perps.map((p) => `${p.coin}=${p.markPrice} (${p.fundingRateAnnualisedPct}% APR)`).join(", "),
);

// 8b. Live analytics tools (4/4)
const imbalance = JSON.parse(
  await createOrderBookImbalanceTool().invoke({ exchange: "hyperliquid", symbol: "BTC", levels: 10 }),
) as { midPrice: number; bias: string; notionalImbalance: number };
check(
  "analytics orderbook imbalance (hyperliquid BTC)",
  imbalance.midPrice > 0 && ["bid-heavy", "ask-heavy", "balanced"].includes(imbalance.bias),
  `mid=${imbalance.midPrice}, bias=${imbalance.bias}, imbalance=${imbalance.notionalImbalance}`,
);

const spread = JSON.parse(
  await createCrossExchangeSpreadTool().invoke({ symbol: "BTC" }),
) as { summary: { venueCount: number; medianMid: number; midDispersionBps: number } | null; errors: unknown[] };
check(
  "analytics cross-exchange spread (BTC 10/10)",
  spread.summary !== null && spread.summary.venueCount === ALL_EXCHANGES.length && spread.errors.length === 0,
  `venues=${spread.summary?.venueCount ?? 0}, median=${spread.summary?.medianMid ?? 0}, dispersion=${spread.summary?.midDispersionBps ?? 0} bps`,
);

const fundingExtremes = JSON.parse(
  await createHyperliquidFundingExtremesTool().invoke({ universeLimit: 30, topN: 3 }),
) as { universeCount: number; highestPositive: { coin: string }[]; mostNegative: { coin: string }[] };
check(
  "analytics hyperliquid funding extremes",
  fundingExtremes.universeCount >= 20 && fundingExtremes.highestPositive.length === 3 && fundingExtremes.mostNegative.length === 3,
  `universe=${fundingExtremes.universeCount}, topPos=${fundingExtremes.highestPositive[0]?.coin ?? "n/a"}, topNeg=${fundingExtremes.mostNegative[0]?.coin ?? "n/a"}`,
);

const candleSummary = JSON.parse(
  await createCandleSummaryTool().invoke({ exchange: "hyperliquid", symbol: "BTC", interval: "1h", limit: 12 }),
) as { count: number; vwap: number; realisedVolatilityBps: number };
check(
  "analytics candle summary (hyperliquid BTC 1h)",
  candleSummary.count >= 10 && candleSummary.vwap > 0,
  `count=${candleSummary.count}, vwap=${candleSummary.vwap}, vol=${candleSummary.realisedVolatilityBps} bps`,
);

// 9. Guarded limit order dry run + guardrail rejections
for (const exchange of ["hyperliquid", "binance"] as const) {
  const mid = ticker.tickers.find((t) => t.exchange === exchange)?.midPrice ?? 0;
  const order = JSON.parse(
    await createLimitOrderTool({ maxNotionalUsd: 50 }).invoke({
      exchange,
      symbol: "BTC",
      side: "buy",
      size: 0.0002,
      price: Math.round(mid * 0.97),
    }),
  ) as { dryRun: boolean; notionalUsd: number; distanceFromMidBps: number };
  check(
    `limit order dry run ${exchange}`,
    order.dryRun && order.notionalUsd <= 50,
    `notional ${order.notionalUsd} USD, ${order.distanceFromMidBps} bps from mid`,
  );
}

const hlMid = ticker.tickers.find((t) => t.exchange === "hyperliquid")?.midPrice ?? 100000;
let notionalBlocked = false;
try {
  await createLimitOrderTool({ maxNotionalUsd: 10 }).invoke({
    exchange: "hyperliquid",
    symbol: "BTC",
    side: "buy",
    size: 0.01,
    price: Math.round(hlMid * 0.99),
  });
} catch {
  notionalBlocked = true;
}
check("limit order notional cap blocks oversized order", notionalBlocked, "blocked > maxNotionalUsd");

let distanceBlocked = false;
try {
  await createLimitOrderTool({ maxNotionalUsd: 500, maxDistanceFromMidBps: 500 }).invoke({
    exchange: "hyperliquid",
    symbol: "BTC",
    side: "buy",
    size: 0.001,
    price: Math.round(hlMid * 0.8),
  });
} catch {
  distanceBlocked = true;
}
check("limit order distance cap blocks far-from-mid price", distanceBlocked, "blocked > maxDistanceFromMidBps");

// Verify cache populated (10 spot/perp clients + HTX futures client = 11)
check("client cache populated", publicClientCacheSize() === 11, `cache size ${publicClientCacheSize()}`);

console.log(`
Summary: ${passed} passed, ${failures} failed.`);
process.exitCode = failures === 0 ? 0 : 1;
