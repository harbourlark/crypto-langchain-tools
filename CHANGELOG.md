# Changelog

## 0.2.0 (2026-12-22)

- Added zero-network `crypto-langchain-tools/analytics` subpath (`src/analytics.ts`) with `computeOrderBookImbalance`, `summariseCrossExchangeSpread`, `summariseCandles` and `rankHyperliquidFundingExtremes`.
- Added 4 new LangChain `tool()` wrappers (`analyse_crypto_orderbook_imbalance`, `analyse_cross_exchange_spread`, `analyse_hyperliquid_funding_extremes`, `analyse_crypto_candles`), bringing `createCryptoLangChainTools()` to 10 tools by default (controlled by `includeAnalyticsTools`).
- Added deterministic `node:test` unit test suite (`test/analytics.test.mjs`) wired into `npm test`, `prepublishOnly` and Node 20/22 CI.
- Extended `npm run smoke` with live mainnet checks for all 4 analytics tools.
- Updated `README.md` with the 10-tool architecture, analytics subpath examples and configuration options.

## 0.1.1 (2026-12-21)

- Added lazy per-exchange public Siebly REST client caching (`src/clients.ts`: `getPublicClient`, `getHtxFuturesClient`, `publicClientCacheSize`, `clearClientCache`) across order books, candles and markets.
- Added strict input validation and exchange/coin deduplication (`src/validation.ts`: `validateSymbol`, `validatePositiveNumber`, `dedupeExchanges`, `normalizeCoins`).
- Added default `exchanges` and `timeoutMs` options to `createCryptoLangChainTools`, `createTickerTool` and `createMarketsTool`.
- Expanded `npm run smoke` with client cache, validation, guardrail and live 10-exchange checks.
- Updated `package.json` exports, `prepublishOnly`, clean `files` list (excluding `dist/examples`) and keywords.
- Expanded `README.md` and added `SECURITY.md`, `CONTRIBUTING.md` and `CHANGELOG.md`.

## 0.1.0 (2026-12-20)

- Initial release with 6 LangChain.js tools across all 10 active Siebly exchange SDKs.
