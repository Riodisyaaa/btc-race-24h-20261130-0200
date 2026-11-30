// btc-race-24h-20261130-0200 — a long-only Donchian-breakout bot for cbBTC/USDC.
//
// Idea: on 1-minute bars, Bitcoin spends most of a day chopping inside a range and
// occasionally breaks out into a multi-hour trend. This bot sits in cash through the
// chop and only buys when the close prints a genuine new high, then rides the trend
// until it breaks down. Every trade has to clear roughly a 26-45 bps round-trip cost,
// so the entry demands a real breakout and the exits are patient.
//
//   Entry:  close > highest high of the previous 90 bars, by at least 5 bps.
//           Full equity (100%), one position, long only.
//   Exit (any one fires): close < lowest low of the previous 90 bars by 5 bps,
//           or the 90-minute return turns below -0.5% (momentum died),
//           or price falls 1% below the entry fill (stop-loss),
//           or price falls 1% below the highest close since entry (trailing stop).
//
// All decisions use only the bars the harness has sent (no wall clock, no network,
// no randomness). Float math on the same inputs is deterministic, so two runs on the
// same data produce identical orders.

import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch, OrderInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const LOOKBACK = 90; // minutes of highs/lows defining the breakout channel
const PAD_BPS = 5; // entry must clear the channel high by this much (in bps)
const MOM_EXIT_BPS = -50; // exit when the 90-minute return falls below -50 bps
const STOP_LOSS_BPS = -100; // exit when price is 100 bps below the entry fill
const TRAIL_BPS = -100; // exit when price is 100 bps below the high since entry
const MAX_SLIPPAGE_BPS = 200; // fills land at the next open; 2% bounds a gap
const DUST_QUOTE_UNITS = 1000n; // $0.001 kept back so a buy never overdraws cash

interface ChannelBar {
  high: number;
  low: number;
  close: number;
}

const history: ChannelBar[] = [];
let entryPrice = 0; // fill price of the open position (USDC per cbBTC)
let highSinceEntry = 0; // highest close seen while holding

function channelHigh(): number {
  let hi = -Infinity;
  for (const b of history) if (b.high > hi) hi = b.high;
  return hi;
}

function channelLow(): number {
  let lo = Infinity;
  for (const b of history) if (b.low < lo) lo = b.low;
  return lo;
}

function bpsMove(from: number, to: number): number {
  return ((to - from) / from) * 10000;
}

await runBars({
  onBatch(state: BarsState, batch: Batch) {
    // Learn the outcome of last minute's orders from the fills this batch carries.
    for (const fill of batch.fills) {
      if (fill.symbol !== SYMBOL || fill.status !== 'filled') continue;
      if (fill.side === 'buy') {
        entryPrice = Number(fill.price) / 100000;
        highSinceEntry = entryPrice;
      } else {
        entryPrice = 0;
        highSinceEntry = 0;
      }
    }

    const bar = state.latest.get(SYMBOL);
    if (bar === undefined) return [];
    const close = Number(bar.c) / 100000;
    const high = Number(bar.h) / 100000;
    const low = Number(bar.l) / 100000;

    // Decide on the channel formed by the bars BEFORE this one, then record this bar.
    const haveHistory = history.length >= LOOKBACK;
    const holding = (state.positions.get(SYMBOL)?.qty ?? 0n) > 0n;
    const orders: OrderInput[] = [];

    if (!state.warmingUp && haveHistory) {
      if (!holding) {
        const channelTop = channelHigh();
        if (close > channelTop * (1 + PAD_BPS / 10000)) {
          const spend = state.cash > DUST_QUOTE_UNITS ? state.cash - DUST_QUOTE_UNITS : 0n;
          if (spend > 0n) {
            orders.push({
              side: 'buy',
              symbol: SYMBOL,
              notional_quote_units: spend,
              max_slippage_bps: MAX_SLIPPAGE_BPS,
            });
          }
        }
      } else {
        const channelBottom = channelLow();
        const brokeDown = close < channelBottom * (1 - PAD_BPS / 10000);
        const momentumDead =
          history.length >= LOOKBACK &&
          bpsMove(history[history.length - LOOKBACK].close, close) < MOM_EXIT_BPS;
        const fromEntry = entryPrice > 0 ? bpsMove(entryPrice, close) : 0;
        const stopHit = entryPrice > 0 && fromEntry < STOP_LOSS_BPS;
        if (close > highSinceEntry) highSinceEntry = close;
        const trailHit =
          highSinceEntry > 0 && bpsMove(highSinceEntry, close) < TRAIL_BPS;
        if (brokeDown || momentumDead || stopHit || trailHit) {
          const qty = state.positions.get(SYMBOL)?.qty ?? 0n;
          if (qty > 0n) {
            orders.push({
              side: 'sell',
              symbol: SYMBOL,
              qty,
              max_slippage_bps: MAX_SLIPPAGE_BPS,
            });
          }
        }
      }
    }

    history.push({ high, low, close });
    if (history.length > LOOKBACK) history.shift();
    return orders;
  },
});
