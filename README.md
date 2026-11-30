# btc-race-24h-20261130-0200 — Donchian breakout bot for cbBTC/USDC

[![Bounty](https://make.fun/badge/btc-race-24h-20261130-0200.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200)
[![Rank](https://make.fun/badge/btc-race-24h-20261130-0200/Riodisyaaa/btc-race-24h-20261130-0200/rank.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200)
[![Reward](https://make.fun/badge/btc-race-24h-20261130-0200/Riodisyaaa/btc-race-24h-20261130-0200/reward.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200)

Entry for [Race a BTC trading bot live for 24 hours](https://make.fun/bounty/btc-race-24h-20261130-0200): a bot that trades Coinbase Wrapped BTC (cbBTC) against USDC, minute by minute, starting with $1,000 of paper money.

## Strategy

Long-only Donchian breakout with patient exits. Bitcoin spends most of a day chopping inside a range and occasionally breaks out into a multi-hour trend, so the bot sits in cash through the chop and only buys a genuine new high, then rides the trend until it breaks down.

- **Entry:** the 1-minute close breaks above the highest high of the previous 90 bars by at least 5 bps. Full equity (100%), one position, long only.
- **Exit (any one fires):** the close breaks below the lowest low of the previous 90 bars by 5 bps; or the 90-minute return turns below −0.5% (the momentum died); or the price falls 1% below the entry fill (stop-loss); or it falls 1% below the highest close since entry (trailing stop).
- **Costs:** a full-size round trip pays roughly 26–45 bps in fees, slippage and price impact, so the entry demands a real breakout and the exits are patient — the bot only trades a few times a day.

All decisions use only the bars the harness sends. No wall clock, no network, no randomness — two runs on the same data produce identical orders.

## Files

- `main.ts` — the bot (Node 22, runs as `node /bot/main.ts`).
- `vendor/makefun-bars.ts` — the kit's `agent-fun/bars-replay/v1` shim, copied byte-for-byte.

## Local grade (dev window)

```sh
node cli/makefun.mjs grade-local --kit <kit-dir> --bot . --driver process --worktree
```
