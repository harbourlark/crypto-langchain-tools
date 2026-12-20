import {
  ALL_EXCHANGES,
  createCandlesTool,
  createHyperliquidFundingTool,
  createLimitOrderTool,
  createMarketsTool,
  createOrderBookTool,
  createTickerTool,
  type ExchangeTicker,
} from "../index.js";

// Live mainnet smoke test: every call goes through tool.invoke(), exactly as an agent would call it.
let failures = 0;
function check(label: string, ok: boolean, detail: string): void {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}: ${detail}`);
}

const ticker = JSON.parse(await createTickerTool().invoke({ symbol: "BTC" })) as {
  tickers: ExchangeTicker[];
  errors: { exchange: string; message: string }[];
};
for (const t of ticker.tickers) {
  check(`ticker ${t.exchange}`, t.midPrice > 0, `${t.market} mid ${t.midPrice} spread ${t.spreadBps} bps (${t.latencyMs} ms)`);
}
for (const e of ticker.errors) check(`ticker ${e.exchange}`, false, e.message);
console.log(`get_crypto_ticker: ${ticker.tickers.length}/${ALL_EXCHANGES.length} exchanges`);

for (const exchange of ["hyperliquid", "binance"] as const) {
  const book = JSON.parse(await createOrderBookTool().invoke({ exchange, symbol: "ETH", depth: 5 })) as {
    market: string; midPrice: number; spreadBps: number; bids: unknown[]; asks: unknown[];
  };
  check(`orderbook ${exchange}`, book.bids.length > 0 && book.asks.length > 0, `${book.market} mid ${book.midPrice} spread ${book.spreadBps} bps`);
}

let candleOk = 0;
for (const exchange of ALL_EXCHANGES) {
  try {
    const res = JSON.parse(await createCandlesTool().invoke({ exchange, symbol: "BTC", interval: "1h", limit: 5 })) as { candles: { close: number }[] };
    const ok = res.candles.length > 0;
    if (ok) candleOk++;
    check(`candles ${exchange}`, ok, `${res.candles.length} candles, last close ${res.candles.at(-1)?.close}`);
  } catch (err) {
    check(`candles ${exchange}`, false, err instanceof Error ? err.message : String(err));
  }
}
console.log(`get_crypto_candles: ${candleOk}/${ALL_EXCHANGES.length} exchanges`);

const markets = JSON.parse(await createMarketsTool().invoke({ base: "BTC" })) as { markets: { exchange: string; symbol: string }[]; errors: unknown[] };
check("markets BTC", markets.markets.length > 0, `${markets.markets.length} primary markets: ${markets.markets.map((m) => `${m.exchange}:${m.symbol}`).join(", ")}`);

const funding = JSON.parse(await createHyperliquidFundingTool().invoke({ coins: ["BTC", "ETH", "SOL"] })) as {
  perps: { coin: string; fundingRateAnnualisedPct: number; openInterest: number; markPrice: number }[];
};
for (const p of funding.perps) {
  check(`funding ${p.coin}`, p.markPrice > 0, `mark ${p.markPrice} funding ${p.fundingRateAnnualisedPct}% APR OI ${p.openInterest}`);
}

for (const exchange of ["hyperliquid", "binance"] as const) {
  const mid = ticker.tickers.find((t) => t.exchange === exchange)?.midPrice ?? 0;
  const order = JSON.parse(
    await createLimitOrderTool({ maxNotionalUsd: 50 }).invoke({
      exchange, symbol: "BTC", side: "buy", size: 0.0002, price: Math.round(mid * 0.97),
    }),
  ) as { dryRun: boolean; notionalUsd: number; distanceFromMidBps: number; request: unknown };
  check(`limit order dry run ${exchange}`, order.dryRun, `notional ${order.notionalUsd} USD, ${order.distanceFromMidBps} bps from mid, request ${JSON.stringify(order.request)}`);
}

console.log(failures === 0 ? "\nAll smoke checks passed." : `\n${failures} smoke check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
