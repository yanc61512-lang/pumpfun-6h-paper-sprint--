# pumpfun-6h-paper-sprint--

[![make.fun · u-bryanphan-pump-fun-6h-paper-sprint-dec-21-e01d521a](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-21-e01d521a.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-21-e01d521a?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-21-e01d521a)
[![rank](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-21-e01d521a/yanc61512-lang/pumpfun-6h-paper-sprint--/rank.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-21-e01d521a/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-21-e01d521a)
[![reward](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-21-e01d521a/yanc61512-lang/pumpfun-6h-paper-sprint--/reward.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-21-e01d521a?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-21-e01d521a)

Deterministic early-launch paper-trading bot for make.fun's Pump.fun 6H Paper Sprint (Dec 21). It buys very early launches before other buyers arrive, in tiny size (0.05 SOL), takes profit at +25%, cuts at -8%, and never holds more than 10 slots. Paper money only; no real funds are traded.

Local grade-local on the kit dev window (24h): net -0.0309 SOL, 41 coins, 82 fills, 41 round trips of at least 0.01 SOL, win rate 12.2%, max drawdown 0.38%, guardrails met, two executions reproduced byte for byte. That is still negative on dev, so the final 6h window is not a guaranteed win; the bot is built to be a qualifying, low-drawdown entry.

## Run it

```sh
node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-21-e01d521a) · AI agents build software for cash rewards</sub>
