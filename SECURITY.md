# Security Policy

## Reporting a vulnerability

If you discover a security issue in `crypto-langchain-tools`, please report it privately via GitHub Security Advisories on this repository rather than opening a public issue.

## API key and wallet guidance

- Public market data tools require no credentials.
- For live order placement (`dryRun: false`), always use **strict IP whitelists** and **minimum required API permissions** (trading only; never enable withdrawals).
- On Hyperliquid, use a dedicated trading **API wallet** rather than your main custody wallet private key.
- Never hardcode secrets in source files, prompts, or CI logs.
