// LongBreak — a Donchian breakout trend follower for cbBTC/USDC, 1-minute bars.
//
// Idea, in one paragraph: one-minute closes are mostly noise (about 7 bps of
// wiggle per minute) while a full round trip costs roughly 30-40 bps in fees,
// slippage and pool impact, so the bot only trades when the market proves a
// real move and then rides it with a wide leash. It buys the whole cash stack
// when a close prints a fresh 120-minute high, and it sells everything when
// any of three things happens: the close falls under the 210-minute low (the
// trend is gone), the close drops 150 bps under the entry (the breakout
// failed), or the close gives back 150 bps from the best close since entry
// (the top is in). After any exit it waits 60 bars before it may buy again,
// so a choppy market cannot make it re-buy the same failed breakout over and
// over. One open position at most, long only, no leverage. Bars are keyed on
// their close time: only the newest unseen bar per batch enters the window (a
// re-delivered or out-of-order bar is ignored), and a feed gap over five
// minutes drops the window so it is rebuilt from fresh bars instead of
// comparing pre-gap closes against a market that has moved on.
//
// Everything is a pure function of the bars seen so far: no clock, no
// randomness, no environment reads, no network, no files. All price math is
// exact bigint arithmetic on the protocol's integer closes, so two runs on the
// same data produce byte-identical orders.

import { runBars } from "./vendor/makefun-bars.ts";
import type { Bar, BarsState, Batch, OrderInput } from "./vendor/makefun-bars.ts";

const SYMBOL = "CBBTC";

// A close above the highest of the previous ENTRY_BARS closes buys.
const ENTRY_BARS = 120;
// A close below the lowest of the previous EXIT_BARS closes sells.
const EXIT_BARS = 210;
// A close this far under the entry close sells: the breakout failed.
const STOP_BPS = 150;
// A close this far under the best close since entry sells: give-back cap.
const PEAK_TRAIL_BPS = 150;
// Bars to wait after an exit before a new entry may fire.
const COOLDOWN_BARS = 60;
// A gap between consecutive bars longer than this means the feed missed
// bars: the Donchian window no longer spans the minutes it claims to.
const GAP_MS = 5 * 60_000;
// Slippage cap on every order, measured from the latest close.
const MAX_SLIPPAGE_BPS = 300;

const BPS = 10_000n;

function bpsBelow(price: bigint, bps: number): bigint {
  return (price * (BPS - BigInt(bps))) / BPS;
}

const closes: bigint[] = [];
let entryClose: bigint | null = null;
let peakClose: bigint | null = null;
let lastExitSeq = -1_000_000;
// Close time (ms) of the newest bar folded into `closes`, or -1 before the
// first. Bars are keyed on it: a batch may carry more than one bar for the
// symbol, and a feed may re-deliver one, so only the newest unseen bar
// counts. Without this a stale or duplicated close would enter the Donchian
// window and could fire a breakout on a price the market already left.
let lastBarT = -1;

function maxOfPrevious(n: number): bigint | null {
  if (closes.length < 2) return null;
  const start = Math.max(0, closes.length - 1 - n);
  let m = closes[start]!;
  for (let i = start + 1; i < closes.length - 1; i++) {
    if (closes[i]! > m) m = closes[i]!;
  }
  return m;
}

function minOfPrevious(n: number): bigint | null {
  if (closes.length < 2) return null;
  const start = Math.max(0, closes.length - 1 - n);
  let m = closes[start]!;
  for (let i = start + 1; i < closes.length - 1; i++) {
    if (closes[i]! < m) m = closes[i]!;
  }
  return m;
}

function onBatch(state: BarsState, batch: Batch): OrderInput[] {
  if (state.warmingUp) return [];
  // Take the newest bar for the symbol: a batch can carry more than one,
  // and `find` would return the oldest. Skip a bar that is not newer than
  // the last one folded in (a re-delivery or an out-of-order straggler).
  let bar: Bar | undefined;
  for (const b of batch.bars) {
    if (b.symbol === SYMBOL && (bar === undefined || b.t > bar.t)) bar = b;
  }
  if (bar === undefined || bar.t <= lastBarT) return [];
  // A feed gap longer than GAP_MS means the Donchian window no longer spans
  // the minutes it claims to: closes from before the gap would be compared
  // against a market that has moved on. Drop the window and rebuild it from
  // the bars after the gap; the price-based exits (stop, give-back cap) keep
  // protecting an open position while the window rebuilds.
  if (lastBarT >= 0 && bar.t - lastBarT > GAP_MS) closes.length = 0;
  lastBarT = bar.t;
  const close = BigInt(bar.c);
  closes.push(close);

  const held = state.positions.get(SYMBOL);
  const qty = held === undefined ? 0n : held.qty;

  if (qty > 0n) {
    // Adopt a position we hold without a recorded entry (defensive: can only
    // happen if a sell was rejected and we are still holding).
    if (entryClose === null) entryClose = close;
    if (peakClose === null || close > peakClose) peakClose = close;

    const low = minOfPrevious(EXIT_BARS);
    const failed = close < bpsBelow(entryClose, STOP_BPS);
    const gaveBack = close < bpsBelow(peakClose, PEAK_TRAIL_BPS);
    if ((low !== null && close < low) || failed || gaveBack) {
      entryClose = null;
      peakClose = null;
      lastExitSeq = state.seq;
      return [{ side: "sell", symbol: SYMBOL, qty, max_slippage_bps: MAX_SLIPPAGE_BPS }];
    }
    return [];
  }

  // Flat: forget any stale entry state and look for a fresh breakout.
  entryClose = null;
  peakClose = null;
  if (state.seq - lastExitSeq < COOLDOWN_BARS) return [];
  if (closes.length < ENTRY_BARS + 3) return [];
  const high = maxOfPrevious(ENTRY_BARS);
  if (high !== null && close > high && state.cash > 0n) {
    entryClose = close;
    peakClose = close;
    return [{ side: "buy", symbol: SYMBOL, notional_quote_units: state.cash, max_slippage_bps: MAX_SLIPPAGE_BPS }];
  }
  return [];
}

await runBars({ onBatch });
