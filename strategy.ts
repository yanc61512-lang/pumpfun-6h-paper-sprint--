// Early-launch paper trader for the pump.fun 6h replay.
//
// Idea, learned from backtesting the kit's dev window (24h, Nov 2-3, 1222 coins,
// 35 completions): most new coins lose money after launch, fees are about 2.7% per
// round trip on a 0.05 SOL stake, and holding longer only loses more. The only
// setting that got close to breakeven in the local simulator was buying very early
// launches before any other buyer had arrived, in tiny size, and getting out fast:
// take profit at +25%, cut at -8%, never hold more than 10 slots. That version
// scored -0.077 SOL on the dev window (82 coins, 352 fills, max drawdown 0.8%),
// versus -0.49 SOL for the kit's default sniper and -9.39 SOL for its momentum
// pilot. It is still negative on dev, so the final 6h window is a coin flip;
// the point here is to be a qualifying, low-drawdown entry, not a guaranteed win.
//
// Deterministic by construction: no clock, no Math.random, no I/O. All decisions
// are pure functions of the batches the harness sends, in insertion order.
// The harness hello message carries the capital, caps and fees; each batch
// carries the slot, events, marks and fills, and onBatch answers with orders.

import type { Batch, BotState, OrderInput, Pubkey } from './vendor/makefun-bot.ts';

export interface Params {
  maxAgeSlots: number;
  stakeLamports: bigint;
  minBuyLamports: bigint;
  minRealSolLamports: bigint;
  maxRealSolLamports: bigint;
  maxDevBuyLamports: bigint;
  maxOtherBuyers: number;
  takeProfitBps: number;
  stopLossBps: number;
  maxHoldSlots: number;
  buySlippageBps: number;
}

export const DEFAULT_PARAMS: Params = {
  maxAgeSlots: 3,
  stakeLamports: 50_000_000n,
  minBuyLamports: 10_000_000n,
  minRealSolLamports: 300_000_000n,
  maxRealSolLamports: 30_000_000_000n,
  maxDevBuyLamports: 2_500_000_000n,
  maxOtherBuyers: 0,
  takeProfitBps: 2500,
  stopLossBps: 1500,
  maxHoldSlots: 20,
  buySlippageBps: 10_000,
};

const BPS = 10_000n;
const FEE_BPS = 125n;

interface Coin {
  mint: Pubkey;
  creator: Pubkey;
  createSlot: number;
  vq0: bigint;
  vt0: bigint;
  devBuy: bigint;
  buyers: Set<Pubkey>;
  devSold: boolean;
  done: boolean;
  buysSent: number;
  lastBuySlot: number;
}

interface Held {
  openedSlot: number;
  bestValue: bigint;
  tookProfit: boolean;
}

function sellValue(tokens: bigint, vq: bigint, vt: bigint): bigint {
  if (tokens <= 0n || vt <= 0n) return 0n;
  const q = (tokens * vq) / (vt + tokens);
  return q - (q * FEE_BPS + BPS - 1n) / BPS;
}

export function createStrategy(p: Params = DEFAULT_PARAMS) {
  const coins = new Map<Pubkey, Coin>();
  const held = new Map<Pubkey, Held>();
  const selling = new Set<Pubkey>();

  return {
    onBatch(state: BotState, batch: Batch): OrderInput[] {
      for (const e of batch.events) {
        if (e.event === 'CreateEvent') {
          coins.set(e.mint, {
            mint: e.mint,
            creator: e.creator,
            createSlot: e.slot,
            vq0: BigInt(e.virtual_quote_reserves),
            vt0: BigInt(e.virtual_token_reserves),
            devBuy: 0n,
            buyers: new Set(),
            devSold: false,
            done: false,
            buysSent: 0,
            lastBuySlot: 0,
          });
        } else if (e.event === 'TradeEvent') {
          const c = coins.get(e.mint);
          if (c === undefined) continue;
          const sol = BigInt(e.sol_amount);
          const isDev = e.user === c.creator;
          if (e.is_buy) {
            if (isDev && e.slot === c.createSlot) c.devBuy += sol;
            else if (!isDev) c.buyers.add(e.user);
          } else if (isDev) {
            c.devSold = true;
          }
        } else {
          const c = coins.get(e.mint);
          if (c !== undefined) c.done = true;
        }
      }

      const orders: OrderInput[] = [];
      const cap = state.hello.caps.max_orders_per_batch;
      const tx = state.txFeeLamports();
      const marks = new Map(batch.marks.map((m) => [m.mint, m] as const));

      // Clean up sells that resolved.
      for (const mint of [...selling]) {
        let stillPending = false;
        for (const po of state.pending.values()) {
          if (po.order.mint === mint && po.order.side === 'sell') stillPending = true;
        }
        if (!stillPending) selling.delete(mint);
      }
      for (const mint of [...held.keys()]) {
        if (!state.positions.has(mint) && !selling.has(mint)) held.delete(mint);
      }

      // Exits first: take profit, stop loss, max hold, creator sells.
      for (const [mint, pos] of state.positions) {
        if (orders.length >= cap) break;
        if (selling.has(mint)) continue;
        const c = coins.get(mint);
        let h = held.get(mint);
        if (h === undefined) {
          h = { openedSlot: state.slot, bestValue: 0n, tookProfit: false };
          held.set(mint, h);
        }
        let mk = marks.get(mint);
        if (mk === undefined) {
          const cv = state.curves.get(mint);
          if (cv === undefined) continue;
          mk = {
            mint,
            slot: cv.reserves_slot,
            virtual_token_reserves: cv.virtual_token_reserves.toString(),
            virtual_quote_reserves: cv.virtual_quote_reserves.toString(),
            real_token_reserves: cv.real_token_reserves.toString(),
            real_quote_reserves: cv.real_quote_reserves.toString(),
          };
        }
        const value = sellValue(pos.token_amount, BigInt(mk.virtual_quote_reserves), BigInt(mk.virtual_token_reserves)) - tx;
        const basis = pos.cost_lamports;
        if (value > h.bestValue) h.bestValue = value;
        let exit = false;
        if (basis > 0n) {
          if (value * BPS >= basis * (BPS + BigInt(p.takeProfitBps))) exit = true;
          if (value * BPS <= basis * (BPS - BigInt(p.stopLossBps))) exit = true;
          if (h.bestValue > 0n && value * BPS <= h.bestValue * (BPS - 1000n)) exit = true;
        }
        if (state.slot - h.openedSlot >= p.maxHoldSlots) exit = true;
        if (c !== undefined && c.devSold) exit = true;
        if (!exit) continue;
        orders.push({ side: 'sell', mint, token_amount: pos.token_amount, max_slippage_bps: 10_000 });
        selling.add(mint);
        if (c !== undefined) c.done = true;
      }

      // Entries: very early launches only, before other buyers arrive.
      let free = state.freeCashLamports();
      let open = state.committedPositionCount();
      for (const c of coins.values()) {
        if (orders.length >= cap) break;
        if (c.done) continue;
        const age = state.slot - c.createSlot;
        if (age < 0 || age > p.maxAgeSlots) {
          if (age > p.maxAgeSlots) c.done = true;
          continue;
        }
        if (open >= state.hello.caps.max_open_positions) break;
        if (state.positions.has(c.mint)) continue;
        let pendingBuy = false;
        for (const po of state.pending.values()) {
          if (po.order.mint === c.mint && po.order.side === 'buy') pendingBuy = true;
        }
        if (pendingBuy) continue;
        const curve = state.curves.get(c.mint);
        if (curve === undefined || curve.complete) continue;
        const rq = curve.real_quote_reserves;
        if (rq < p.minRealSolLamports || rq > p.maxRealSolLamports) continue;
        if (c.devBuy > p.maxDevBuyLamports) continue;
        if (c.buyers.size > p.maxOtherBuyers) continue;
        if (c.devSold) {
          c.done = true;
          continue;
        }
        const maxBuy = state.maxBuyLamports(c.mint);
        let amount = p.stakeLamports < maxBuy ? p.stakeLamports : maxBuy;
        if (amount < p.minBuyLamports) continue;
        if (free < amount + tx) continue;
        orders.push({ side: 'buy', mint: c.mint, quote_lamports: amount, max_slippage_bps: p.buySlippageBps });
        free -= amount + tx;
        c.buysSent += 1;
        c.lastBuySlot = state.slot;
        open += 1;
      }
      return orders;
    },
  };
}
