import { randomUUID } from "crypto";
import { getStore } from "@/lib/db";
import { newServerSeed, fairFloats, hashSeed, normalizeClientSeed } from "@/lib/fair";
import { signToken, verifyToken } from "@/lib/token";
import { assertStake, MAX_STAKE } from "./engine";
import { payoutFor } from "@/lib/money";

const TILES = 25;

export type MinesState = {
  betId: string;
  userId: string;
  stake: number;
  mines: number[];
  revealed: number[];
  nonce: number;
  serverSeed: string;
  clientSeed: string;
};

export function minesMultiplier(mines: number, picks: number): number {
  if (picks <= 0) return 1;
  let probability = 1;
  for (let i = 0; i < picks; i += 1) {
    probability *= (TILES - mines - i) / (TILES - i);
  }
  if (probability <= 0) return 0;
  return Math.floor((0.99 / probability) * 100) / 100;
}

function pickMines(seed: string, clientSeed: string, nonce: number, count: number): number[] {
  const floats = fairFloats(seed, clientSeed, nonce, TILES * 2);
  const indexes = Array.from({ length: TILES }, (_, i) => i);
  // Fisher-Yates déterministe
  for (let i = indexes.length - 1; i > 0; i -= 1) {
    const j = Math.floor(floats[i] * (i + 1));
    [indexes[i], indexes[j]] = [indexes[j], indexes[i]];
  }
  return indexes.slice(0, count).sort((a, b) => a - b);
}

export async function startMines(userId: string, rawStake: unknown, rawMines: unknown, clientSeedInput: unknown) {
  const stake = assertStake(rawStake);
  const minesCount = Math.min(24, Math.max(1, Math.round(Number(rawMines) || 3)));
  const store = getStore();

  const betId = randomUUID();
  await store.debit(userId, stake, "bet", betId, { game: "mines" });

  const serverSeed = newServerSeed();
  const clientSeed = normalizeClientSeed(clientSeedInput);
  const nonce = Date.now() % 1_000_000;
  const state: MinesState = {
    betId,
    userId,
    stake: Math.min(stake, MAX_STAKE),
    mines: pickMines(serverSeed, clientSeed, nonce, minesCount),
    revealed: [],
    nonce,
    serverSeed,
    clientSeed,
  };

  await store.insertBet({
    id: betId,
    userId,
    game: "mines",
    stake,
    payout: 0,
    multiplier: null,
    status: "pending",
    result: { mines: minesCount, picks: [] },
    fair: { serverSeedHash: hashSeed(serverSeed), clientSeed, nonce },
  });

  return {
    token: signToken(state as unknown as Record<string, unknown>),
    betId,
    mines: minesCount,
    multiplier: 1,
    balance: await store.getBalance(userId),
  };
}

export async function revealMines(userId: string, token: unknown, tile: unknown) {
  const state = verifyToken<MinesState & Record<string, unknown>>(token);
  if (!state || state.userId !== userId) throw new Error("Partie expirée, relance une mise");
  const index = Math.round(Number(tile));
  if (!Number.isInteger(index) || index < 0 || index >= TILES) throw new Error("Case invalide");
  if (state.revealed.includes(index)) throw new Error("Case déjà révélée");

  const store = getStore();
  const hitMine = state.mines.includes(index);

  if (hitMine) {
    await store.updateBet(state.betId, {
      status: "lost",
      payout: 0,
      multiplier: 0,
      result: { mines: state.mines.length, picks: state.revealed, hit: index, exploded: true },
    });
    return {
      hitMine: true,
      exploded: true,
      mines: state.mines,
      revealed: state.revealed,
      multiplier: 0,
      payout: 0,
      balance: await store.getBalance(userId),
      finished: true,
    };
  }

  const revealed = [...state.revealed, index];
  const multiplier = minesMultiplier(state.mines.length, revealed.length);
  const payout = payoutFor(state.stake, multiplier);

  if (revealed.length === TILES - state.mines.length) {
    await store.credit(userId, payout, "win", state.betId, { game: "mines", multiplier });
    await store.updateBet(state.betId, {
      status: "won",
      payout,
      multiplier,
      result: { mines: state.mines.length, picks: revealed, cleared: true },
    });
    return {
      hitMine: false,
      exploded: false,
      mines: state.mines,
      revealed,
      multiplier,
      payout,
      balance: await store.getBalance(userId),
      finished: true,
      cleared: true,
    };
  }

  return {
    hitMine: false,
    exploded: false,
    mines: null,
    revealed,
    multiplier,
    payout,
    balance: await store.getBalance(userId),
    finished: false,
    token: signToken({ ...state, revealed } as unknown as Record<string, unknown>),
  };
}

export async function cashoutMines(userId: string, token: unknown) {
  const state = verifyToken<MinesState & Record<string, unknown>>(token);
  if (!state || state.userId !== userId) throw new Error("Partie expirée");
  if (state.revealed.length === 0) throw new Error("Révèle au moins une case");

  const store = getStore();
  const multiplier = minesMultiplier(state.mines.length, state.revealed.length);
  const payout = payoutFor(state.stake, multiplier);

  await store.credit(userId, payout, "win", state.betId, { game: "mines", multiplier });
  await store.updateBet(state.betId, {
    status: "cashed_out",
    payout,
    multiplier,
    result: { mines: state.mines.length, picks: state.revealed, cashout: true },
  });

  return {
    mines: state.mines,
    revealed: state.revealed,
    multiplier,
    payout,
    balance: await store.getBalance(userId),
    finished: true,
  };
}
