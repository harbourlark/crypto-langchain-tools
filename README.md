# crypto-langchain-tools

LangChain.js tools for live crypto market data and guarded limit orders across 10 exchanges, led by Hyperliquid. Every request goes through the open-source [Siebly](https://siebly.io) TypeScript SDKs, so there are no hand-written REST calls, signing code or hardcoded endpoints to maintain.

Works with `bindTools()` on any LangChain chat model, LangGraph agents (`createReactAgent`) and plain `tool.invoke()` calls.

## Tools

| Tool | What it returns |
| --- | --- |
| `get_crypto_ticker` | Live best bid, best ask, mid and spread across all 10 exchanges in one call |
| `get_crypto_orderbook` | Live L2 bids and asks, mid and spread for one exchange |
| `get_crypto_candles` | Live OHLCV candles (1m to 1d) |
| `get_crypto_markets` | Live markets and instruments: status, tick size, step size, minimum size, max leverage |
| `get_hyperliquid_funding` | Hyperliquid perp funding (hourly and annualised), open interest, mark, oracle and mid prices |
| `prepare_or_place_limit_order` | Validates a limit order against the live mid and a USD notional cap. Dry run by default |

## Supported exchanges and SDKs

| Exchange | Siebly SDK | Market used |
| --- | --- | --- |
| Hyperliquid | [`@siebly/hyperliquid-api`](https://github.com/sieblyio/hyperliquid-api) | Perps (`BTC`) |
| Binance | [`binance`](https://github.com/sieblyio/binance) | Spot (`BTCUSDT`) |
| Bybit | [`bybit-api`](https://github.com/sieblyio/bybit-api) | Spot (`BTCUSDT`) |
| OKX | [`okx-api`](https://github.com/sieblyio/okx-api) | Spot (`BTC-USDT`) |
| Bitget | [`bitget-api`](https://github.com/sieblyio/bitget-api) | Spot (`BTCUSDT`) |
| KuCoin | [`kucoin-api`](https://github.com/sieblyio/kucoin-api) | Spot (`BTC-USDT`) |
| Gate.io | [`gateio-api`](https://github.com/sieblyio/gateio-api) | Spot (`BTC_USDT`) |
| Coinbase | [`coinbase-api`](https://github.com/sieblyio/coinbase-api) | Advanced Trade (`BTC-USD`) |
| Kraken | [`@siebly/kraken-api`](https://github.com/sieblyio/kraken-api) | Spot (`XBTUSD`) |
| HTX | [`@siebly/htx-api`](https://github.com/sieblyio/htx-api) | Spot (`btcusdt`) |

Symbols are passed as a base asset (`BTC`, `ETH`, `SOL`) and mapped to each venue's format for you.

## Install

```bash
git clone https://github.com/harbourlark/crypto-langchain-tools.git
cd crypto-langchain-tools
npm install
npm run build
```

Requires Node.js 20 or later. Public market data needs no API keys.

## Quick start: Hyperliquid with a LangGraph agent

```ts
import { ChatOpenAI } from "@langchain/openai";
import { createReactAgent } from "@langchain/langgraph/prebuilt";
import { createCryptoLangChainTools } from "crypto-langchain-tools";

const agent = createReactAgent({
  llm: new ChatOpenAI({ model: "gpt-4o-mini" }),
  tools: createCryptoLangChainTools(),
});

const result = await agent.invoke({
  messages: [{ role: "user", content: "What are Hyperliquid funding rates for BTC and ETH, and how does the BTC mid compare across exchanges?" }],
});
console.log(result.messages.at(-1)?.content);
```

## Calling tools directly

```ts
import { createHyperliquidFundingTool, createTickerTool } from "crypto-langchain-tools";

const funding = await createHyperliquidFundingTool().invoke({ coins: ["BTC", "ETH"] });
const tickers = await createTickerTool().invoke({ symbol: "BTC" });
```

The helpers behind the tools are exported too: `fetchTicker`, `fetchExchangeOrderBook`, `fetchCandles`, `inspectBase`, `searchMarkets`, `fetchHyperliquidPerps`, `prepareLimitOrder` and `placeLimitOrder`.

## Limit orders and API keys

`prepare_or_place_limit_order` always:

1. validates size and price,
2. rejects orders above `maxNotionalUsd` (default 100 USD),
3. fetches the live mid and rejects prices more than `maxDistanceFromMidBps` away (default 1000 bps),
4. returns the exact typed SDK request.

With `dryRun: true` (the default) nothing is sent. With `dryRun: false` and credentials configured, the order is submitted through the Siebly SDK for that exchange:

```ts
const tools = createCryptoLangChainTools({
  maxNotionalUsd: 50,
  credentials: {
    hyperliquid: { privateKey: process.env.HL_AGENT_PRIVATE_KEY!, accountAddress: process.env.HL_ACCOUNT! },
    binance: { apiKey: process.env.BINANCE_API_KEY!, apiSecret: process.env.BINANCE_API_SECRET! },
  },
});
```

When you create API keys for this, use strict IP whitelists and grant each key only the minimum permissions it needs (for example trading only, never withdrawals). On Hyperliquid, prefer a dedicated API wallet (agent key) over your main wallet key. Keep credentials in environment variables or a secret manager, never in prompts or source control. Leave the order tool out entirely with `includeOrderTool: false` if your agent only needs market data.

## Live smoke test

```bash
npm run smoke
```

This invokes the real LangChain tools against mainnet: `get_crypto_ticker` and `get_crypto_candles` on all 10 exchanges, `get_crypto_orderbook` on Hyperliquid and Binance, `get_crypto_markets`, `get_hyperliquid_funding`, and dry-run limit orders on Hyperliquid and Binance.

## Related

- Siebly SDK docs: [docs.siebly.com](https://docs.siebly.com/) and the [Hyperliquid SDK guide](https://docs.siebly.com/hyperliquid/)
- All Siebly SDKs and projects: [siebly.com](https://siebly.com)
- Vercel AI SDK version of this toolset: [harbourlark/crypto-ai-sdk-tools](https://github.com/harbourlark/crypto-ai-sdk-tools)

## Licence

MIT
