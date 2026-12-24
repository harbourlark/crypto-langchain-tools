# crypto-langchain-tools

[![CI](https://github.com/harbourlark/crypto-langchain-tools/actions/workflows/ci.yml/badge.svg)](https://github.com/harbourlark/crypto-langchain-tools/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/crypto-langchain-tools.svg)](https://www.npmjs.com/package/crypto-langchain-tools)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178c6.svg)](https://www.typescriptlang.org/)

LangChain.js and LangGraph tools for live crypto market data and guarded limit orders across 10 major exchanges, led by Hyperliquid. Every request runs through the open-source [Siebly](https://siebly.io) TypeScript SDKs ([siebly.com](https://siebly.com), [docs.siebly.com](https://docs.siebly.com/)), so there are no hand-written REST calls, custom signing logic or hardcoded endpoints to maintain.

Works with `bindTools()` on any LangChain chat model, LangGraph agents (`createReactAgent`), and direct `tool.invoke()` calls. Public market data needs zero API keys.

## Installation

```bash
npm install crypto-langchain-tools @langchain/core
```

## Architecture

```text
LangChain.js model / LangGraph agent (bindTools or createReactAgent)
  |
  v
createCryptoLangChainTools(options)   <-- Zod schemas + validation + guardrails
  |
  +--> get_crypto_ticker              --> cached Siebly REST clients (10 exchanges)
  +--> get_crypto_orderbook           --> cached Siebly REST clients (L2 book)
  +--> get_crypto_candles             --> cached Siebly REST clients (OHLCV)
  +--> get_crypto_markets             --> cached Siebly REST clients (instruments)
  +--> get_hyperliquid_funding        --> @siebly/hyperliquid-api (funding & OI)
  +--> analyse_crypto_orderbook_imbalance   --> top-of-book notional imbalance & bias
  +--> analyse_cross_exchange_spread        --> 10-venue dispersion & crossed spread
  +--> analyse_hyperliquid_funding_extremes --> top positive & negative perp APRs
  +--> analyse_crypto_candles               --> VWAP, period return & realised vol
  +--> prepare_or_place_limit_order   --> live mid check + USD cap (dryRun: true default)
```

## Tools

| Tool | Description | Auth required |
| --- | --- | --- |
| `get_crypto_ticker` | Live best bid, best ask, mid price and spread (bps) across up to 10 exchanges in one call | None |
| `get_crypto_orderbook` | Live L2 bids and asks, mid price and spread for one asset on one exchange | None |
| `get_crypto_candles` | Live OHLCV candles (`1m`, `5m`, `15m`, `1h`, `4h`, `1d`) | None |
| `get_crypto_markets` | Live market specs: symbol, status, tick size, step size, minimum size, max leverage | None |
| `get_hyperliquid_funding` | Hyperliquid perpetual funding (1h and annualised APR), open interest, mark, oracle and mid prices | None |
| `analyse_crypto_orderbook_imbalance` | Bid/ask notional volume, signed imbalance and directional bias for one asset on one exchange | None |
| `analyse_cross_exchange_spread` | Cross-exchange price dispersion, lowest ask, highest bid, crossed spread and tightest/widest venue spreads | None |
| `analyse_hyperliquid_funding_extremes` | Ranks highest positive and most negative live Hyperliquid perp funding rates across top-volume markets | None |
| `analyse_crypto_candles` | OHLCV period return, VWAP, average bar range (bps) and realised volatility (bps) | None |
| `prepare_or_place_limit_order` | Validates a limit order against the live mid price and a USD notional cap. Defaults to `dryRun: true` | Only when `dryRun: false` |

## Supported exchanges and Siebly SDKs

All 10 active Siebly exchange SDKs are wired in with lazy client caching (`src/clients.ts`):

| Exchange | Siebly SDK | Docs | Market format |
| --- | --- | --- | --- |
| Hyperliquid | [`@siebly/hyperliquid-api`](https://github.com/sieblyio/hyperliquid-api) | [Hyperliquid docs](https://docs.siebly.com/hyperliquid/) | Perps (`BTC-PERP`) |
| Binance | [`binance`](https://github.com/sieblyio/binance) | [Binance docs](https://docs.siebly.com/binance/) | Spot (`BTCUSDT`) |
| Bybit | [`bybit-api`](https://github.com/sieblyio/bybit-api) | [Bybit docs](https://docs.siebly.com/bybit/) | Spot (`BTCUSDT`) |
| OKX | [`okx-api`](https://github.com/sieblyio/okx-api) | [OKX docs](https://docs.siebly.com/okx/) | Spot (`BTC-USDT`) |
| Bitget | [`bitget-api`](https://github.com/sieblyio/bitget-api) | [Bitget docs](https://docs.siebly.com/bitget/) | Spot (`BTCUSDT`) |
| KuCoin | [`kucoin-api`](https://github.com/sieblyio/kucoin-api) | [KuCoin docs](https://docs.siebly.com/kucoin/) | Spot (`BTC-USDT`) |
| Gate.io | [`gateio-api`](https://github.com/sieblyio/gateio-api) | [Gate.io docs](https://docs.siebly.com/gateio/) | Spot (`BTC_USDT`) |
| Coinbase | [`coinbase-api`](https://github.com/sieblyio/coinbase-api) | [Coinbase docs](https://docs.siebly.com/coinbase/) | Advanced Trade (`BTC-USD`) |
| Kraken | [`@siebly/kraken-api`](https://github.com/sieblyio/kraken-api) | [Kraken docs](https://docs.siebly.com/kraken/) | Spot (`XBTUSD`) |
| HTX | [`@siebly/htx-api`](https://github.com/sieblyio/htx-api) | [HTX docs](https://docs.siebly.com/htx/) | Spot (`btcusdt`) / Linear swaps for klines |

Pass symbols as a base asset (`BTC`, `ETH`, `SOL`). Quote suffixes such as `USDT`, `USDC`, `USD` or `-PERP` are normalised automatically.

## Install

```bash
git clone https://github.com/harbourlark/crypto-langchain-tools.git
cd crypto-langchain-tools
npm install
npm run build
```

Requires Node.js 20 or later.

## Quick start: LangGraph agent on Hyperliquid and 9 other venues

```ts
import { ChatOpenAI } from "@langchain/openai";
import { createReactAgent } from "@langchain/langgraph/prebuilt";
import { createCryptoLangChainTools } from "crypto-langchain-tools";

const tools = createCryptoLangChainTools({
  maxNotionalUsd: 100,
  maxDistanceFromMidBps: 500,
});

const agent = createReactAgent({
  llm: new ChatOpenAI({ model: "gpt-4o-mini", temperature: 0 }),
  tools,
});

const result = await agent.invoke({
  messages: [
    {
      role: "user",
      content:
        "Compare live BTC prices across Hyperliquid, Binance and Coinbase, check Hyperliquid BTC funding, and prepare a dry-run 25 USD buy limit order on Hyperliquid 1% below mid.",
    },
  ],
});

console.log(result.messages.at(-1)?.content);
```

## Quick start: bindTools() or direct tool invocation

```ts
import { createHyperliquidFundingTool, createTickerTool } from "crypto-langchain-tools";

const tickerTool = createTickerTool({ exchanges: ["hyperliquid", "binance", "coinbase"] });
const tickerJson = await tickerTool.invoke({ symbol: "ETH" });
console.log(JSON.parse(tickerJson));

const fundingTool = createHyperliquidFundingTool();
const fundingJson = await fundingTool.invoke({ coins: ["BTC", "ETH", "SOL"] });
console.log(JSON.parse(fundingJson));
```

## Pure zero-network analytics subpath

Import the deterministic analytics helpers directly from `crypto-langchain-tools/analytics` if you want to run order book, spread, funding or candle calculations over snapshots you already fetched:

```ts
import {
  computeOrderBookImbalance,
  rankHyperliquidFundingExtremes,
  summariseCandles,
  summariseCrossExchangeSpread,
} from "crypto-langchain-tools/analytics";
```

## Configuration options

`createCryptoLangChainTools(options)` accepts:

| Option | Type | Default | Purpose |
| --- | --- | --- | --- |
| `includeOrderTool` | `boolean` | `true` | Set `false` for strictly read-only agents |
| `includeAnalyticsTools` | `boolean` | `true` | Include the 4 market analytics tools (10 tools total by default, 6 when `false`) |
| `exchanges` | `readonly ExchangeId[]` | All 10 exchanges | Default venue subset for ticker and markets tools |
| `timeoutMs` | `number` | `12000` | Per-exchange timeout (ms) for market catalogue lookups |
| `maxNotionalUsd` | `number` | `100` | Hard USD cap checked before preparing or placing any limit order |
| `maxDistanceFromMidBps` | `number` | `1000` | Hard price-band guard (basis points from live mid) |
| `credentials` | `ExchangeCredentials` | `undefined` | Optional per-exchange API credentials, used only when `dryRun: false` |

## Verify live against all 10 exchanges (no API keys)

```bash
npm run typecheck
npm run build
npm test
npm run smoke
```

`npm run smoke` verifies client cache reuse and teardown, input validation and deduplication, order guardrails, and live public mainnet requests across all 10 exchanges (ticker, order book, candles, markets and Hyperliquid perp funding).

## API key security and permissions

- Public market data tools require **no API keys**. Keep `includeOrderTool: false` or leave `dryRun: true` unless live order execution is explicitly needed.
- Whenever you create exchange API keys for live order submission, apply **strict IP whitelists** and grant **only the minimum permissions required** (spot or derivatives trading only; never enable withdrawals).
- On Hyperliquid, use a dedicated **API wallet (agent wallet)** authorised only for trading, never your main custody wallet private key.
- Never commit API keys, passphrases or private keys to source control, and never expose them in prompts or tool logs. See [SECURITY.md](SECURITY.md) for reporting guidelines.

## Troubleshooting

- **Exchange timeout or geo-restriction on one venue**: `get_crypto_ticker` and `get_crypto_markets` use `Promise.allSettled`, so one slow or blocked exchange is reported in `errors` without failing the other venues. Narrow the default set via `createCryptoLangChainTools({ exchanges: [...] })`.
- **Invalid symbol error**: Symbols are validated against `/^[A-Za-z0-9._:/-]{1,32}$/`. Pass clean base assets such as `BTC`, `ETH` or `SOL`.
- **Resetting cached clients**: Call `clearClientCache()` between isolated runs or test suites if you need fresh SDK instances.

## Related Siebly projects

- [Siebly](https://siebly.io) / [siebly.com](https://siebly.com) and [Siebly Docs](https://docs.siebly.com/) ([Hyperliquid SDK docs](https://docs.siebly.com/hyperliquid/))
- [harbourlark/hyperliquid-api-mcp](https://github.com/harbourlark/hyperliquid-api-mcp): Hyperliquid MCP server
- [harbourlark/crypto-exchange-mcp-server](https://github.com/harbourlark/crypto-exchange-mcp-server): 10-exchange MCP server
- [harbourlark/crypto-ai-sdk-tools](https://github.com/harbourlark/crypto-ai-sdk-tools): Vercel AI SDK tools across all 10 exchanges
- [harbourlark/crypto-openai-agent-tools](https://github.com/harbourlark/crypto-openai-agent-tools): OpenAI Agents SDK tools
- [harbourlark/crypto-anthropic-tools](https://github.com/harbourlark/crypto-anthropic-tools): Anthropic SDK tools
- [harbourlark/crypto-gemini-tools](https://github.com/harbourlark/crypto-gemini-tools): Google Gemini `@google/genai` tools
- [harbourlark/langgraph-crypto-agent](https://github.com/harbourlark/langgraph-crypto-agent): Full LangGraph multi-node crypto agent

## License

MIT
