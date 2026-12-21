# Changelog

## 0.1.1 (2026-12-21)

- Added lazy per-exchange public Siebly REST client caching (`src/clients.ts`: `getPublicClient`, `getHtxFuturesClient`, `publicClientCacheSize`, `clearClientCache`) across order books, candles and markets.
- Added strict input validation and exchange/coin deduplication (`src/validation.ts`: `validateSymbol`, `validatePositiveNumber`, `dedupeExchanges`, `normalizeCoins`).
- Added default `exchanges` and `timeoutMs` options to `createCryptoLangChainTools`, `createTickerTool` and `createMarketsTool`.
- Expanded `npm run smoke` with client cache, validation, guardrail and live 10-exchange checks.
- Updated `package.json` exports, `prepublishOnly`, clean `files` list (excluding `dist/examples`) and keywords.
- Expanded `README.md` and added `SECURITY.md`, `CONTRIBUTING.md` and `CHANGELOG.md`.

## 0.1.0 (2026-12-20)

- Initial release with 6 LangChain.js tools across all 10 active Siebly exchange SDKs.
