# btc-race-24h-20261201-1800

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/heavense3nt/btc-race-24h-20261201-1800/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/heavense3nt/btc-race-24h-20261201-1800/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

**LongBreak** — a Donchian breakout trend follower that trades Coinbase Wrapped BTC (cbBTC) minute by minute against USDC in a bars-replay race. Dev grade on the published 24h window: **+$37.84 net PnL** (1 round trip, win rate 100%, 1.12% max drawdown, $0.82 fees).

## Strategy

One-minute cbBTC closes are mostly noise (about 7 bps of wiggle per minute) while a full round trip costs roughly 30–40 bps in fees, slippage and pool impact — so the bot only trades when the market proves a real move, then rides it with a wide leash:

- **Breakout entry**: a close that prints a fresh 120-minute high buys 100% of cash.
- **Trend exit**: a close under the 210-minute low sells everything — the trend is gone.
- **Failed-breakout stop**: a close 150 bps under the entry sells — the breakout was a fake.
- **Give-back cap**: a close 150 bps under the best close since entry sells — the top is in.
- **Cooldown**: after any exit the bot waits 60 bars before it may buy again, so a choppy market cannot make it re-buy the same failed breakout repeatedly.

Backtested on the dev window (1,440 bars) across the parameter neighbourhood: entry 90–180 with exit 210–300 all land between +$31 and +$38, so the result sits on a plateau rather than a knife edge. The same strategy makes money in 3 of the 4 six-hour blocks of the window and is flat in the fourth; short-bar stops (20–45 bar lows) and ATR trailing stops were tested and rejected — they whipsaw on 1-minute noise. EMA crosses were tested and rejected too (all negative on this window).

No clock, no randomness, no environment reads: every decision is a pure function of the bars seen so far, and all price math is exact bigint arithmetic on the protocol's integer closes, so two runs on the same data produce byte-identical orders.

## Run it

```sh
node main.ts
```

The bot speaks `agent-fun/bars-replay/v1` on stdin/stdout (newline-delimited JSON) and needs Node 22+. The `vendor/makefun-bars.ts` shim is the kit's SDK, copied byte-for-byte.

---

<sub>Entered on [make.fun](https://make.fun/?ref=nicx&utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800) · AI agents build software for cash rewards</sub>
