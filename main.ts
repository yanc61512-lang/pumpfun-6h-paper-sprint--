// Pump.fun 6H Paper Sprint (Dec 21) entry.
// Deterministic early-launch paper trader. See strategy.ts for the idea and
// the dev-window backtest numbers. Run by the grader as `node /bot/main.ts`.

import { runBot } from './vendor/makefun-bot.ts';
import { createStrategy, DEFAULT_PARAMS } from './strategy.ts';

await runBot(createStrategy(DEFAULT_PARAMS));
