import { randomUUID } from "crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "fs";
import { join } from "path";
import type {
  AviatorRoundRecord,
  BetInput,
  BetRecord,
  PaymentRecord,
  PendingAviatorBet,
  SessionUser,
  Store,
  WalletTx,
  WalletTxType,
} from "./types";

type MemoryState = {
  users: Map<string, SessionUser>;
  balances: Map<string, number>;
  transactions: Map<string, WalletTx[]>;
  bets: Map<string, BetRecord[]>;
  payments: Map<string, PaymentRecord>;
  webhooks: Set<string>;
  rounds: Map<string, AviatorRoundRecord>;
};

const DATA_DIR = join(process.cwd(), ".data");
const DATA_FILE = join(DATA_DIR, "demo-state.json");
const DEMO_STARTING_BALANCE = 25_000;

const globalForDemo = globalThis as unknown as { __boulaDemo?: MemoryState };

function emptyState(): MemoryState {
  return {
    users: new Map(),
    balances: new Map(),
    transactions: new Map(),
    bets: new Map(),
    payments: new Map(),
    webhooks: new Set(),
    rounds: new Map(),
  };
}

function hydrate(): MemoryState {
  const state = emptyState();
  try {
    const parsed = JSON.parse(readFileSync(DATA_FILE, "utf8")) as Record<string, [string, never][]>;
    for (const [key, value] of parsed.users ?? []) state.users.set(key, value);
    for (const [key, value] of parsed.balances ?? []) state.balances.set(key, value);
    for (const [key, value] of parsed.transactions ?? []) state.transactions.set(key, value);
    for (const [key, value] of parsed.bets ?? []) state.bets.set(key, value);
    for (const [key, value] of parsed.payments ?? []) state.payments.set(key, value);
    for (const value of (parsed.webhooks as unknown as string[]) ?? []) state.webhooks.add(value);
    for (const [key, value] of parsed.rounds ?? []) state.rounds.set(key, value);
  } catch {
    // Premier lancement : aucune donnée à restaurer.
  }
  return state;
}

function state(): MemoryState {
  if (!globalForDemo.__boulaDemo) globalForDemo.__boulaDemo = hydrate();
  return globalForDemo.__boulaDemo;
}

/** Persiste l'état démo sur disque : les soldes et parties survivent au redémarrage. */
function persist() {
  const current = globalForDemo.__boulaDemo;
  if (!current) return;
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    const payload = JSON.stringify({
      users: [...current.users],
      balances: [...current.balances],
      transactions: [...current.transactions],
      bets: [...current.bets],
      payments: [...current.payments],
      webhooks: [...current.webhooks],
      rounds: [...current.rounds],
    });
    writeFileSync(`${DATA_FILE}.tmp`, payload);
    renameSync(`${DATA_FILE}.tmp`, DATA_FILE);
  } catch (error) {
    console.warn("[demo] impossible d'écrire l'état local", error);
  }
}

function pushTx(userId: string, tx: WalletTx) {
  const all = state().transactions.get(userId) ?? [];
  all.unshift(tx);
  state().transactions.set(userId, all.slice(0, 200));
}

export const memoryStore: Store = {
  async ensureUser(user) {
    const s = state();
    if (!s.users.has(user.id)) {
      s.users.set(user.id, {
        id: user.id,
        phone: user.phone,
        displayName: user.displayName,
        firstName: user.displayName,
        demo: true,
      });
      s.balances.set(user.id, DEMO_STARTING_BALANCE);
      pushTx(user.id, {
        id: randomUUID(),
        type: "bonus",
        amount: DEMO_STARTING_BALANCE,
        balanceAfter: DEMO_STARTING_BALANCE,
        status: "completed",
        reference: "demo-welcome",
        createdAt: new Date().toISOString(),
        metadata: { label: "Crédit de démonstration" },
      });
      persist();
    }
  },

  async getProfile(userId) {
    return state().users.get(userId) ?? null;
  },

  async getBalance(userId) {
    return state().balances.get(userId) ?? 0;
  },

  async listTransactions(userId, limit = 30) {
    return (state().transactions.get(userId) ?? []).slice(0, limit);
  },

  async listBets(userId, limit = 30) {
    return (state().bets.get(userId) ?? []).slice(0, limit);
  },

  async getStats(userId) {
    const bets = state().bets.get(userId) ?? [];
    return {
      wagered: bets.reduce((sum, b) => sum + b.stake, 0),
      won: bets.reduce((sum, b) => sum + b.payout, 0),
      bets: bets.length,
    };
  },

  async debit(userId, amount, type, reference, metadata) {
    const balance = state().balances.get(userId) ?? 0;
    if (amount <= 0) throw new Error("invalid_amount");
    if (balance < amount) throw new Error("insufficient_funds");
    const next = Math.round((balance - amount) * 100) / 100;
    state().balances.set(userId, next);
    pushTx(userId, {
      id: randomUUID(),
      type,
      amount: -amount,
      balanceAfter: next,
      status: "completed",
      reference,
      createdAt: new Date().toISOString(),
      metadata,
    });
    persist();
    return next;
  },

  async credit(userId, amount, type: WalletTxType, reference, metadata) {
    const balance = state().balances.get(userId) ?? 0;
    if (amount < 0) throw new Error("invalid_amount");
    const next = Math.round((balance + amount) * 100) / 100;
    state().balances.set(userId, next);
    pushTx(userId, {
      id: randomUUID(),
      type,
      amount,
      balanceAfter: next,
      status: "completed",
      reference,
      createdAt: new Date().toISOString(),
      metadata,
    });
    persist();
    return next;
  },

  async insertBet(bet: BetInput) {
    const all = state().bets.get(bet.userId) ?? [];
    all.unshift({
      id: bet.id,
      game: bet.game,
      stake: bet.stake,
      payout: bet.payout,
      multiplier: bet.multiplier,
      status: bet.status,
      result: bet.result ?? null,
      createdAt: new Date().toISOString(),
    });
    state().bets.set(bet.userId, all.slice(0, 200));
    persist();
  },

  async updateBet(id, patch) {
    for (const [userId, bets] of state().bets) {
      const bet = bets.find((b) => b.id === id);
      if (bet) {
        Object.assign(bet, patch);
        state().bets.set(userId, bets);
        persist();
        return;
      }
    }
  },

  async insertPayment(payment) {
    state().payments.set(payment.id, payment);
    persist();
  },

  async updatePayment(id, patch) {
    const payment = state().payments.get(id);
    if (payment) {
      state().payments.set(id, { ...payment, ...patch });
      persist();
    }
  },

  async getPaymentByRef(providerRef) {
    for (const payment of state().payments.values()) {
      if (payment.providerRef === providerRef) return payment;
    }
    return null;
  },

  async getPaymentById(id) {
    return state().payments.get(id) ?? null;
  },

  async listStaleWithdrawals({ before, userId, limit = 20 }) {
    const cutoff = Date.parse(before);
    return [...state().payments.values()]
      .filter(
        (payment) =>
          payment.kind === "withdrawal" &&
          payment.status === "processing" &&
          (!userId || payment.userId === userId) &&
          Date.parse(payment.createdAt) < cutoff,
      )
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(0, limit);
  },

  async completeDeposit(paymentId) {
    const payment = state().payments.get(paymentId);
    if (!payment || payment.kind !== "deposit" || payment.status === "completed") return false;

    await memoryStore.credit(payment.userId, payment.amount, "deposit", payment.id, {
      provider: "yabetoo",
      settled: "deposit",
    });
    payment.status = "completed";
    state().payments.set(paymentId, payment);
    persist();
    return true;
  },

  async failWithdrawal(paymentId, reason) {
    const payment = state().payments.get(paymentId);
    if (!payment || payment.kind !== "withdrawal") return false;
    if (["completed", "failed", "cancelled"].includes(payment.status)) return false;

    await memoryStore.credit(payment.userId, payment.amount, "refund", payment.id, {
      reason,
      kind: "withdrawal",
    });
    payment.status = "failed";
    payment.metadata = { ...(payment.metadata ?? {}), failureReason: reason };
    state().payments.set(paymentId, payment);
    persist();
    return true;
  },

  async recordWebhook(eventId) {
    if (state().webhooks.has(eventId)) return false;
    state().webhooks.add(eventId);
    persist();
    return true;
  },

  async getActiveAviatorRound() {
    const active = [...state().rounds.values()]
      .filter((round) => round.endedAt === null)
      .sort((a, b) => b.roundNumber - a.roundNumber);
    return active[0] ?? null;
  },

  async getLatestAviatorRoundNumber() {
    let latest = 0;
    for (const round of state().rounds.values()) {
      latest = Math.max(latest, round.roundNumber);
    }
    return latest;
  },

  async saveAviatorRound(round) {
    state().rounds.set(round.id, round);
    persist();
  },

  async listPendingAviatorBets(roundNumber) {
    const result: PendingAviatorBet[] = [];
    for (const [userId, bets] of state().bets) {
      for (const bet of bets) {
        if (bet.game !== "aviator" || bet.status !== "pending") continue;
        const data = (bet.result ?? {}) as Record<string, unknown>;
        const round = Number(data.round);
        if (roundNumber !== undefined && round !== roundNumber) continue;
        const auto = Number(data.autoCashout);
        result.push({
          id: bet.id,
          userId,
          stake: bet.stake,
          autoCashout: Number.isFinite(auto) && auto >= 1.01 ? auto : null,
        });
      }
    }
    return result;
  },

  async refundPendingBet(bet, reason) {
    for (const bets of state().bets.values()) {
      const record = bets.find((item) => item.id === bet.id);
      if (!record) continue;
      if (record.status !== "pending") return false;

      record.status = "cancelled";
      record.payout = bet.stake;
      record.multiplier = 1;
      record.result = { ...(record.result ?? {}), refunded: true, refundReason: reason };
      persist();

      await memoryStore.credit(bet.userId, bet.stake, "refund", bet.id, {
        reason,
        game: "aviator",
      });
      return true;
    }
    return false;
  },
};
