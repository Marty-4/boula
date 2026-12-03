import { randomUUID } from "crypto";
import { getStore } from "@/lib/db";
import { newServerSeed, hashSeed, normalizeClientSeed, fairFloat } from "@/lib/fair";
import { signToken, verifyToken } from "@/lib/token";
import { assertStake } from "./engine";
import { payoutFor } from "@/lib/money";

const SUITS = ["♠", "♥", "♦", "♣"] as const;
const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] as const;
const DECKS = 6;

export type Card = { rank: string; suit: string; hidden?: boolean };

type Shoe = { rank: string; suit: string }[];

export type BlackjackState = {
  betId: string;
  userId: string;
  stake: number;
  serverSeed: string;
  clientSeed: string;
  nonce: number;
  cursor: number;
  shoe: Shoe;
  player: Card[];
  dealer: Card[];
  doubled?: boolean;
};

function buildShoe(seed: string, clientSeed: string, nonce: number): Shoe {
  const cards: Shoe = [];
  for (let d = 0; d < DECKS; d += 1) {
    for (const suit of SUITS) for (const rank of RANKS) cards.push({ rank, suit });
  }
  // Fisher-Yates déterministe basé sur le provably fair
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(fairFloat(seed, clientSeed, nonce, i) * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function handValue(cards: Card[] | readonly Card[]): number {
  let total = 0;
  let aces = 0;
  for (const card of cards) {
    if (card.rank === "A") {
      aces += 1;
      total += 11;
    } else if (["J", "Q", "K", "10"].includes(card.rank)) {
      total += 10;
    } else {
      total += Number(card.rank);
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return total;
}

function isBlackjack(cards: Card[]): boolean {
  return cards.length === 2 && handValue(cards) === 21;
}

function dealFrom(state: BlackjackState, count: number): Card[] {
  const dealt = state.shoe.slice(state.cursor, state.cursor + count);
  state.cursor += count;
  return dealt;
}

function publicDealer(cards: Card[], reveal: boolean): Card[] {
  if (reveal) return cards;
  return cards.map((card, index) => (index === 0 ? card : { ...card, hidden: true }));
}

function tokenFor(state: BlackjackState): string {
  return signToken(state as unknown as Record<string, unknown>);
}

async function settle(
  state: BlackjackState,
  outcome: "win" | "lose" | "push" | "blackjack",
  revealDealer: Card[],
  extra: Record<string, unknown> = {},
) {
  const store = getStore();
  const playerValue = handValue(state.player);
  const dealerValue = handValue(revealDealer);

  let multiplier = 0;
  let payout = 0;
  if (outcome === "blackjack") {
    multiplier = 2.5;
    payout = payoutFor(state.stake, multiplier);
  } else if (outcome === "win") {
    multiplier = state.doubled ? 2 : 2;
    payout = payoutFor(state.stake * (state.doubled ? 2 : 1), 2);
  } else if (outcome === "push") {
    multiplier = 1;
    payout = state.doubled ? state.stake * 2 : state.stake;
  }

  if (payout > 0) {
    await store.credit(state.userId, payout, "win", state.betId, {
      game: "blackjack",
      multiplier: state.doubled && multiplier > 0 ? multiplier / 2 : multiplier,
    });
  }

  await store.updateBet(state.betId, {
    status: outcome === "lose" ? "lost" : payout > state.stake * (state.doubled ? 2 : 1) ? "won" : "cashed_out",
    payout,
    multiplier,
    result: {
      player: state.player,
      dealer: revealDealer,
      playerValue,
      dealerValue,
      outcome,
      ...extra,
    },
  });

  return {
    finished: true,
    outcome,
    player: state.player,
    dealer: revealDealer,
    playerValue,
    dealerValue,
    multiplier,
    payout,
    balance: await store.getBalance(state.userId),
  };
}

export async function startBlackjack(userId: string, rawStake: unknown, clientSeedInput: unknown) {
  const stake = assertStake(rawStake);
  const store = getStore();
  const betId = randomUUID();
  await store.debit(userId, stake, "bet", betId, { game: "blackjack" });

  const serverSeed = newServerSeed();
  const clientSeed = normalizeClientSeed(clientSeedInput);
  const nonce = Date.now() % 1_000_000;
  const state: BlackjackState = {
    betId,
    userId,
    stake,
    serverSeed,
    clientSeed,
    nonce,
    cursor: 0,
    shoe: buildShoe(serverSeed, clientSeed, nonce),
    player: [],
    dealer: [],
  };

  state.player = dealFrom(state, 2);
  state.dealer = dealFrom(state, 2);

  await store.insertBet({
    id: betId,
    userId,
    game: "blackjack",
    stake,
    payout: 0,
    multiplier: null,
    status: "pending",
    result: { player: state.player },
    fair: { serverSeedHash: hashSeed(serverSeed), clientSeed, nonce },
  });

  if (isBlackjack(state.player) || isBlackjack(state.dealer)) {
    if (isBlackjack(state.player) && isBlackjack(state.dealer)) {
      return { ...(await settle(state, "push", state.dealer)), token: null };
    }
    if (isBlackjack(state.player)) {
      return { ...(await settle(state, "blackjack", state.dealer)), token: null };
    }
    return { ...(await settle(state, "lose", state.dealer)), token: null };
  }

  return {
    finished: false,
    token: tokenFor(state),
    player: state.player,
    dealer: publicDealer(state.dealer, false),
    playerValue: handValue(state.player),
    dealerValue: handValue([state.dealer[0]]),
    betId,
    balance: await store.getBalance(userId),
  };
}

export async function hitBlackjack(userId: string, token: unknown) {
  const state = verifyToken<BlackjackState & Record<string, unknown>>(token);
  if (!state || state.userId !== userId) throw new Error("Partie expirée");
  if (state.doubled) throw new Error("Mise déjà doublée");

  state.player = [...state.player, ...dealFrom(state, 1)];
  const value = handValue(state.player);

  if (value > 21) {
    return { ...(await settle(state, "lose", state.dealer)), token: null };
  }
  if (value === 21) {
    return standInternal(state);
  }

  return {
    finished: false,
    token: tokenFor(state),
    player: state.player,
    dealer: publicDealer(state.dealer, false),
    playerValue: value,
    dealerValue: handValue([state.dealer[0]]),
    balance: await getStore().getBalance(userId),
  };
}

export async function standBlackjack(userId: string, token: unknown) {
  const state = verifyToken<BlackjackState & Record<string, unknown>>(token);
  if (!state || state.userId !== userId) throw new Error("Partie expirée");
  return standInternal(state);
}

async function standInternal(state: BlackjackState) {
  const dealer = [...state.dealer];
  while (handValue(dealer) < 17) {
    dealer.push(...dealFrom(state, 1));
  }
  state.dealer = dealer;

  const playerValue = handValue(state.player);
  const dealerValue = handValue(dealer);

  if (dealerValue > 21 || playerValue > dealerValue) return settle(state, "win", dealer);
  if (playerValue === dealerValue) return settle(state, "push", dealer);
  return settle(state, "lose", dealer);
}

export async function doubleBlackjack(userId: string, token: unknown) {
  const state = verifyToken<BlackjackState & Record<string, unknown>>(token);
  if (!state || state.userId !== userId) throw new Error("Partie expirée");
  if (state.player.length !== 2) throw new Error("Double uniquement au premier tour");

  const store = getStore();
  await store.debit(userId, state.stake, "bet", state.betId, { game: "blackjack", double: true });
  state.doubled = true;
  state.player = [...state.player, ...dealFrom(state, 1)];

  if (handValue(state.player) > 21) {
    return { ...(await settle(state, "lose", state.dealer)), token: null };
  }
  return standInternal(state);
}
