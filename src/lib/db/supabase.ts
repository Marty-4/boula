import { createAdminClient } from "@/lib/supabase/admin";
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

function num(value: unknown): number {
  const parsed = typeof value === "string" ? Number(value) : (value as number);
  return Number.isFinite(parsed) ? parsed : 0;
}

function mapTx(row: Record<string, unknown>): WalletTx {
  return {
    id: String(row.id),
    type: row.type as WalletTxType,
    amount: num(row.amount),
    balanceAfter: num(row.balance_after),
    status: String(row.status ?? "completed"),
    reference: (row.reference as string | null) ?? null,
    createdAt: String(row.created_at),
    metadata: (row.metadata as Record<string, unknown>) ?? undefined,
  };
}

function mapBet(row: Record<string, unknown>): BetRecord {
  return {
    id: String(row.id),
    game: String(row.game),
    stake: num(row.stake),
    payout: num(row.payout),
    multiplier: row.multiplier === null ? null : num(row.multiplier),
    status: row.status as BetRecord["status"],
    result: (row.result as Record<string, unknown>) ?? null,
    createdAt: String(row.created_at),
  };
}

function mapPayment(row: Record<string, unknown>): PaymentRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    kind: row.kind as PaymentRecord["kind"],
    amount: num(row.amount),
    status: row.status as PaymentRecord["status"],
    providerRef: (row.provider_ref as string | null) ?? null,
    phone: (row.phone as string | null) ?? null,
    operator: (row.operator as string | null) ?? null,
    createdAt: String(row.created_at),
    metadata: (row.metadata as Record<string, unknown>) ?? undefined,
  };
}

function mapRound(row: Record<string, unknown>): AviatorRoundRecord {
  return {
    id: String(row.id),
    roundNumber: Number(row.round_number),
    serverSeed: String(row.server_seed),
    serverSeedHash: String(row.server_seed_hash),
    crashAt: num(row.crash_at),
    phase: row.phase as AviatorRoundRecord["phase"],
    bettingEndsAt: String(row.betting_ends_at),
    startedAt: (row.started_at as string | null) ?? null,
    endedAt: (row.ended_at as string | null) ?? null,
  };
}

export const supabaseStore: Store = {
  async ensureUser(user) {
    const admin = createAdminClient();
    await admin
      .from("profiles")
      .upsert(
        { user_id: user.id, phone: user.phone, display_name: user.displayName },
        { onConflict: "user_id", ignoreDuplicates: true },
      );
    await admin
      .from("wallets")
      .upsert({ user_id: user.id }, { onConflict: "user_id", ignoreDuplicates: true });
  },

  async getProfile(userId) {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("profiles")
      .select("user_id, phone, display_name")
      .eq("user_id", userId)
      .maybeSingle();
    if (error || !data) return null;
    const user: SessionUser = {
      id: String(data.user_id),
      phone: (data.phone as string | null) ?? null,
      displayName: (data.display_name as string | null) ?? null,
      firstName: (data.display_name as string | null) ?? null,
      demo: false,
    };
    return user;
  },

  async getBalance(userId) {
    const admin = createAdminClient();
    const { data } = await admin.from("wallets").select("balance").eq("user_id", userId).maybeSingle();
    return num(data?.balance);
  },

  async listTransactions(userId, limit = 30) {
    const admin = createAdminClient();
    const { data } = await admin
      .from("transactions")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit);
    return (data ?? []).map(mapTx);
  },

  async listBets(userId, limit = 30) {
    const admin = createAdminClient();
    const { data } = await admin
      .from("bets")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit);
    return (data ?? []).map(mapBet);
  },

  async getStats(userId) {
    const admin = createAdminClient();
    const { data } = await admin.from("bets").select("stake, payout").eq("user_id", userId).limit(5000);
    const rows = data ?? [];
    return {
      wagered: rows.reduce((sum, r) => sum + num(r.stake), 0),
      won: rows.reduce((sum, r) => sum + num(r.payout), 0),
      bets: rows.length,
    };
  },

  async debit(userId, amount, type, reference, metadata = {}) {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("casino_debit", {
      p_user: userId,
      p_amount: amount,
      p_type: type,
      p_reference: reference,
      p_metadata: metadata,
    });
    if (error) throw new Error(error.message);
    return num(data);
  },

  async credit(userId, amount, type, reference, metadata = {}) {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("casino_credit", {
      p_user: userId,
      p_amount: amount,
      p_type: type,
      p_reference: reference,
      p_metadata: metadata,
    });
    if (error) throw new Error(error.message);
    return num(data);
  },

  async insertBet(bet: BetInput) {
    const admin = createAdminClient();
    const { error } = await admin.from("bets").insert({
      id: bet.id,
      user_id: bet.userId,
      game: bet.game,
      stake: bet.stake,
      payout: bet.payout,
      multiplier: bet.multiplier,
      status: bet.status,
      result: bet.result ?? {},
      fair: bet.fair ?? {},
    });
    if (error) throw new Error(error.message);
  },

  async updateBet(id, patch) {
    const admin = createAdminClient();
    const update: Record<string, unknown> = {};
    if (patch.payout !== undefined) update.payout = patch.payout;
    if (patch.multiplier !== undefined) update.multiplier = patch.multiplier;
    if (patch.status !== undefined) update.status = patch.status;
    if (patch.result !== undefined) update.result = patch.result;
    if (Object.keys(update).length === 0) return;
    await admin.from("bets").update(update).eq("id", id);
  },

  async insertPayment(payment) {
    const admin = createAdminClient();
    const { error } = await admin.from("payments").insert({
      id: payment.id,
      user_id: payment.userId,
      kind: payment.kind,
      amount: payment.amount,
      status: payment.status,
      provider: "yabetoo",
      provider_ref: payment.providerRef,
      phone: payment.phone,
      operator: payment.operator,
      metadata: payment.metadata ?? {},
    });
    if (error) throw new Error(error.message);
  },

  async updatePayment(id, patch) {
    const admin = createAdminClient();
    const update: Record<string, unknown> = {};
    if (patch.status !== undefined) update.status = patch.status;
    if (patch.providerRef !== undefined) update.provider_ref = patch.providerRef;
    if (patch.metadata !== undefined) update.metadata = patch.metadata;
    if (Object.keys(update).length === 0) return;
    await admin.from("payments").update(update).eq("id", id);
  },

  async getPaymentByRef(providerRef) {
    const admin = createAdminClient();
    const { data } = await admin
      .from("payments")
      .select("*")
      .eq("provider_ref", providerRef)
      .maybeSingle();
    return data ? mapPayment(data) : null;
  },

  async getPaymentById(id) {
    const admin = createAdminClient();
    const { data } = await admin.from("payments").select("*").eq("id", id).maybeSingle();
    return data ? mapPayment(data) : null;
  },

  async listStaleWithdrawals({ before, userId, limit = 20 }) {
    const admin = createAdminClient();
    let query = admin
      .from("payments")
      .select("*")
      .eq("kind", "withdrawal")
      .eq("status", "processing")
      .lt("created_at", before)
      .order("created_at", { ascending: true })
      .limit(limit);
    if (userId) query = query.eq("user_id", userId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapPayment);
  },

  async completeDeposit(paymentId) {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("casino_complete_deposit", { p_payment: paymentId });
    if (error) throw new Error(error.message);
    return data === true;
  },

  async failWithdrawal(paymentId, reason) {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("casino_fail_withdrawal", {
      p_payment: paymentId,
      p_reason: reason,
    });
    if (error) throw new Error(error.message);
    return data === true;
  },

  async recordWebhook(eventId, type, payload) {
    const admin = createAdminClient();
    const { error } = await admin
      .from("webhook_events")
      .insert({ provider: "yabetoo", event_id: eventId, event_type: type, payload });
    if (error) {
      if (error.code === "23505") return false;
      throw new Error(error.message);
    }
    return true;
  },

  async getActiveAviatorRound() {
    const admin = createAdminClient();
    const { data } = await admin
      .from("aviator_rounds")
      .select("*")
      .is("ended_at", null)
      .order("round_number", { ascending: false })
      .limit(1)
      .maybeSingle();
    return data ? mapRound(data) : null;
  },

  async getLatestAviatorRoundNumber() {
    const admin = createAdminClient();
    const { data } = await admin
      .from("aviator_rounds")
      .select("round_number")
      .order("round_number", { ascending: false })
      .limit(1)
      .maybeSingle();
    return data ? Number(data.round_number) : 0;
  },

  async saveAviatorRound(round) {
    const admin = createAdminClient();
    const { error } = await admin.from("aviator_rounds").upsert(
      {
        id: round.id,
        round_number: round.roundNumber,
        server_seed: round.serverSeed,
        server_seed_hash: round.serverSeedHash,
        crash_at: round.crashAt,
        phase: round.phase,
        betting_ends_at: round.bettingEndsAt,
        started_at: round.startedAt,
        ended_at: round.endedAt,
      },
      { onConflict: "id" },
    );
    if (error) throw new Error(error.message);
  },

  async listPendingAviatorBets(roundNumber) {
    const admin = createAdminClient();
    const { data } = await admin
      .from("bets")
      .select("id, user_id, stake, result")
      .eq("game", "aviator")
      .eq("status", "pending");

    const pending: PendingAviatorBet[] = [];
    for (const row of data ?? []) {
      const result = (row.result ?? {}) as Record<string, unknown>;
      const round = Number(result.round);
      if (roundNumber !== undefined && round !== roundNumber) continue;
      const auto = Number(result.autoCashout);
      pending.push({
        id: String(row.id),
        userId: String(row.user_id),
        stake: num(row.stake),
        autoCashout: Number.isFinite(auto) && auto >= 1.01 ? auto : null,
      });
    }
    return pending;
  },

  async refundPendingBet(bet, reason) {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("casino_refund_bet", {
      p_bet_id: bet.id,
      p_user: bet.userId,
      p_amount: bet.stake,
      p_reason: reason,
    });
    if (error) throw new Error(error.message);
    return data === true;
  },
};
