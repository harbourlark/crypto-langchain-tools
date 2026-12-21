# Contributing

Contributions are welcome.

## Development setup

```bash
npm install
npm run typecheck
npm run build
npm run smoke
```

## Guidelines

- Keep all exchange calls routed through the 10 active Siebly SDKs (`@siebly/hyperliquid-api`, `binance`, `bybit-api`, `okx-api`, `bitget-api`, `kucoin-api`, `gateio-api`, `coinbase-api`, `@siebly/kraken-api`, `@siebly/htx-api`). Never add raw `fetch` calls or hardcoded exchange base URLs.
- Reuse exported SDK types and keep TypeScript `strict: true` clean.
- Keep pull requests focused and run `npm run typecheck && npm run build && npm run smoke` before opening a PR.
