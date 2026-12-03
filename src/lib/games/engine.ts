import { randomUUID } from "crypto";
import { getStore } from "@/lib/db";
import { fairFloat, fairFloats } from "@/lib/fair";
import { payoutFor } from "@/lib/money";
import type { BetRecord } from "@/lib/db/types";

export const MIN_STAKE = 100;
export const MAX_STAKE = 500_000;

export type InstantGame = "dice" | "limbo" | "wheel" | "coinflip" | "roulette" | "slots" | "plinko";

export type PlayOutcome = {
  multiplier: number;
  payout: number;
  status: BetRecord["status"];
  result: Record<string, unknown>;
  fair: Record<string, unknown>;
};

export type PlayContext = {
  stake: number;
  nonce: number;
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
};

export function assertStake(value: unknown): number {
  const stake = Math.round(Number(value));
  if (!Number.isFinite(stake) || stake < MIN_STAKE) throw new Error(`Mise minimum : ${MIN_STAKE}`);
  if (stake > MAX_STAKE) throw new Error(`Mise maximum : ${MAX_STAKE}`);
  return stake;
}

function win(ctx: PlayContext, stake: number, multiplier: number, result: Record<string, unknown>): PlayOutcome {
  const rounded = Math.round(multiplier * 100) / 100;
  const payout = payoutFor(stake, rounded);
  return {
    multiplier: rounded,
    payout,
    status: payout > stake ? "won" : payout > 0 ? "cashed_out" : "lost",
    result: { ...result, multiplier: rounded, payout },
    fair: {
      serverSeedHash: ctx.serverSeedHash,
      serverSeed: ctx.serverSeed,
      clientSeed: ctx.clientSeed,
      nonce: ctx.nonce,
    },
  };
}

function lose(ctx: PlayContext, result: Record<string, unknown>): PlayOutcome {
  return {
    multiplier: 0,
    payout: 0,
    status: "lost",
    result: { ...result, multiplier: 0, payout: 0 },
    fair: {
      serverSeedHash: ctx.serverSeedHash,
      serverSeed: ctx.serverSeed,
      clientSeed: ctx.clientSeed,
      nonce: ctx.nonce,
    },
  };
}

function number(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

// ---------------------------------------------------------------------------
// Dice
// ---------------------------------------------------------------------------
function playDice(ctx: PlayContext, stake: number, params: Record<string, unknown>): PlayOutcome {
  const direction = params.direction === "under" ? "under" : "over";
  const target = Math.min(95, Math.max(5, Math.round(number(params.target, 50))));
  const chance = direction === "over" ? (100 - target) / 100 : target / 100;
  const multiplier = Math.max(1.01, Math.floor((0.99 / chance) * 100) / 100);
  const roll = Math.floor(fairFloat(ctx.serverSeed, ctx.clientSeed, ctx.nonce, 0) * 10000) / 100;
  const won = direction === "over" ? roll > target : roll < target;
  const result = { roll, target, direction, chance: Math.round(chance * 10000) / 100 };
  return won ? win(ctx, stake, multiplier, result) : lose(ctx, result);
}

// ---------------------------------------------------------------------------
// Limbo
// ---------------------------------------------------------------------------
function playLimbo(ctx: PlayContext, stake: number, params: Record<string, unknown>): PlayOutcome {
  const target = Math.min(1_000_000, Math.max(1.01, number(params.target, 2)));
  const h = Math.min(0.999999, fairFloat(ctx.serverSeed, ctx.clientSeed, ctx.nonce, 0));
  const raw = 0.99 / (1 - h);
  const result = { target, value: Math.floor(raw * 100) / 100 };
  return raw >= target ? win(ctx, stake, target, result) : lose(ctx, result);
}

// ---------------------------------------------------------------------------
// Coinflip
// ---------------------------------------------------------------------------
function playCoinflip(ctx: PlayContext, stake: number, params: Record<string, unknown>): PlayOutcome {
  const choice = params.choice === "tails" ? "tails" : "heads";
  const value = fairFloat(ctx.serverSeed, ctx.clientSeed, ctx.nonce, 0) < 0.5 ? "heads" : "tails";
  const result = { choice, value };
  return choice === value ? win(ctx, stake, 1.98, result) : lose(ctx, result);
}

// ---------------------------------------------------------------------------
// Wheel
// ---------------------------------------------------------------------------
const WHEEL_SEGMENTS: Record<string, { value: number; weight: number }[]> = {
  low: [
    { value: 0, weight: 27 },
    { value: 1.2, weight: 50 },
    { value: 1.5, weight: 18 },
    { value: 2, weight: 6 },
    { value: 3, weight: 1 },
  ],
  medium: [
    { value: 0, weight: 60 },
    { value: 1.5, weight: 20 },
    { value: 2, weight: 10 },
    { value: 3, weight: 6 },
    { value: 5, weight: 3.2 },
    { value: 10, weight: 0.8 },
    { value: 25, weight: 0.2 },
  ],
  high: [
    { value: 0, weight: 88 },
    { value: 3, weight: 6 },
    { value: 6, weight: 3.5 },
    { value: 12, weight: 1.8 },
    { value: 30, weight: 0.5 },
    { value: 100, weight: 0.2 },
  ],
};

function playWheel(ctx: PlayContext, stake: number, params: Record<string, unknown>): PlayOutcome {
  const risk = typeof params.risk === "string" && WHEEL_SEGMENTS[params.risk] ? params.risk : "low";
  const segments = WHEEL_SEGMENTS[risk];
  const total = segments.reduce((sum, s) => sum + s.weight, 0);
  let ticket = fairFloat(ctx.serverSeed, ctx.clientSeed, ctx.nonce, 0) * total;
  let index = segments.length - 1;
  for (let i = 0; i < segments.length; i += 1) {
    ticket -= segments[i].weight;
    if (ticket <= 0) {
      index = i;
      break;
    }
  }
  const segment = segments[index];
  const result = { risk, index, value: segment.value, segments: segments.map((s) => s.value) };
  return segment.value > 0 ? win(ctx, stake, segment.value, result) : lose(ctx, result);
}

// ---------------------------------------------------------------------------
// Roulette européenne (0-36)
// ---------------------------------------------------------------------------
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

function playRoulette(ctx: PlayContext, stake: number, params: Record<string, unknown>): PlayOutcome {
  const bet = typeof params.bet === "string" ? params.bet : "red";
  const value = Math.min(36, Math.max(0, Math.round(number(params.value, 0))));
  const spin = Math.min(36, Math.floor(fairFloat(ctx.serverSeed, ctx.clientSeed, ctx.nonce, 0) * 37));
  const color = spin === 0 ? "green" : RED.has(spin) ? "red" : "black";

  let won = false;
  let multiplier = 0;
  switch (bet) {
    case "number":
      won = spin === value;
      multiplier = 36;
      break;
    case "red":
    case "black":
      won = color === bet;
      multiplier = 2;
      break;
    case "even":
      won = spin !== 0 && spin % 2 === 0;
      multiplier = 2;
      break;
    case "odd":
      won = spin !== 0 && spin % 2 === 1;
      multiplier = 2;
      break;
    case "low":
      won = spin >= 1 && spin <= 18;
      multiplier = 2;
      break;
    case "high":
      won = spin >= 19 && spin <= 36;
      multiplier = 2;
      break;
    case "dozen":
      won = value >= 1 && value <= 3 && Math.ceil(spin / 12) === value;
      multiplier = 3;
      break;
    default:
      won = false;
  }

  const result = { spin, color, bet, value, payoutMultiplier: multiplier };
  return won ? win(ctx, stake, multiplier, result) : lose(ctx, result);
}

// ---------------------------------------------------------------------------
// Slots 3 rouleaux
// ---------------------------------------------------------------------------
const SLOT_SYMBOLS = [
  { id: "seven", emoji: "7️⃣", triple: 25 },
  { id: "diamond", emoji: "💎", triple: 15 },
  { id: "bell", emoji: "🔔", triple: 10 },
  { id: "bar", emoji: "🍫", triple: 6 },
  { id: "cherry", emoji: "🍒", triple: 4 },
] as const;

function playSlots(ctx: PlayContext, stake: number, _params: Record<string, unknown>): PlayOutcome {
  const floats = fairFloats(ctx.serverSeed, ctx.clientSeed, ctx.nonce, 3);
  const reels = floats.map((f) => SLOT_SYMBOLS[Math.min(SLOT_SYMBOLS.length - 1, Math.floor(f * SLOT_SYMBOLS.length))]);
  const result = { reels: reels.map((r) => r.id), emojis: reels.map((r) => r.emoji) };

  if (reels[0].id === reels[1].id && reels[1].id === reels[2].id) {
    return win(ctx, stake, reels[0].triple, result);
  }
  if (reels[0].id === reels[1].id || reels[1].id === reels[2].id || reels[0].id === reels[2].id) {
    return win(ctx, stake, 1, result); // paire : mise remboursée
  }
  return lose(ctx, result);
}

// ---------------------------------------------------------------------------
// Plinko (12 rangées)
// ---------------------------------------------------------------------------
const PLINKO_TABLES: Record<string, number[]> = {
  low: [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10],
  medium: [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33],
  high: [170, 40, 10, 3, 1, 0.2, 0.2, 0.2, 1, 3, 10, 40, 170],
};

function playPlinko(ctx: PlayContext, stake: number, params: Record<string, unknown>): PlayOutcome {
  const risk = typeof params.risk === "string" && PLINKO_TABLES[params.risk] ? params.risk : "medium";
  const rows = 12;
  const floats = fairFloats(ctx.serverSeed, ctx.clientSeed, ctx.nonce, rows);
  const path: number[] = [];
  let rights = 0;
  for (const f of floats) {
    const right = f >= 0.5;
    path.push(right ? 1 : 0);
    if (right) rights += 1;
  }
  const table = PLINKO_TABLES[risk];
  const multiplier = table[Math.min(table.length - 1, rights)];
  const result = { risk, rights, path, multipliers: table, slot: rights };
  return multiplier > 0 ? win(ctx, stake, multiplier, result) : lose(ctx, result);
}

// ---------------------------------------------------------------------------
// Dispatch + règlement atomique
// ---------------------------------------------------------------------------
const PLAYERS: Record<InstantGame, (ctx: PlayContext, stake: number, params: Record<string, unknown>) => PlayOutcome> = {
  dice: playDice,
  limbo: playLimbo,
  coinflip: playCoinflip,
  wheel: playWheel,
  roulette: playRoulette,
  slots: playSlots,
  plinko: playPlinko,
};

export function isInstantGame(value: string): value is InstantGame {
  return value in PLAYERS;
}

export function computeOutcome(
  game: InstantGame,
  ctx: PlayContext,
  stake: number,
  params: Record<string, unknown>,
): PlayOutcome {
  return PLAYERS[game](ctx, stake, params);
}

export async function settleInstantBet(input: {
  userId: string;
  game: InstantGame;
  stake: number;
  outcome: PlayOutcome;
  params: Record<string, unknown>;
}): Promise<{ betId: string; outcome: PlayOutcome; balance: number }> {
  const store = getStore();
  const betId = randomUUID();

  await store.debit(input.userId, input.stake, "bet", betId, { game: input.game });

  try {
    await store.insertBet({
      id: betId,
      userId: input.userId,
      game: input.game,
      stake: input.stake,
      payout: input.outcome.payout,
      multiplier: input.outcome.multiplier,
      status: input.outcome.status,
      result: { ...input.outcome.result, params: input.params },
      fair: input.outcome.fair,
    });
  } catch (error) {
    // Le pari n'a pas pu être enregistré : on restitue la mise.
    await store
      .credit(input.userId, input.stake, "refund", betId, { reason: "bet_record_failed" })
      .catch((refundError) => console.error("[games] restitution impossible", refundError));
    throw error;
  }

  if (input.outcome.payout > 0) {
    await store.credit(input.userId, input.outcome.payout, "win", betId, {
      game: input.game,
      multiplier: input.outcome.multiplier,
    });
  }

  const balance = await store.getBalance(input.userId);
  return { betId, outcome: input.outcome, balance };
}
