export type SessionUser = {
  id: string;
  phone: string | null;
  displayName: string | null;
  firstName: string | null;
  demo: boolean;
};

export type WalletTxType = "deposit" | "withdrawal" | "bet" | "win" | "refund" | "bonus";

export type WalletTx = {
  id: string;
  type: WalletTxType;
  amount: number;
  balanceAfter: number;
  status: string;
  reference: string | null;
  createdAt: string;
  metadata?: Record<string, unknown>;
};

export type BetRecord = {
  id: string;
  game: string;
  stake: number;
  payout: number;
  multiplier: number | null;
  status: "pending" | "won" | "lost" | "cashed_out" | "cancelled";
  result?: Record<string, unknown> | null;
  createdAt: string;
};

export type PaymentKind = "deposit" | "withdrawal";

export type PaymentRecord = {
  id: string;
  userId: string;
  kind: PaymentKind;
  amount: number;
  status: "pending" | "processing" | "completed" | "failed" | "cancelled";
  providerRef: string | null;
  phone: string | null;
  operator: string | null;
  createdAt: string;
  metadata?: Record<string, unknown>;
};

export type BetInput = {
  id: string;
  userId: string;
  game: string;
  stake: number;
  payout: number;
  multiplier: number | null;
  status: BetRecord["status"];
  result?: Record<string, unknown> | null;
  fair?: Record<string, unknown> | null;
};

/** Manche Aviator persistée pour survivre à un redémarrage du serveur. */
export type AviatorRoundRecord = {
  id: string;
  roundNumber: number;
  serverSeed: string;
  serverSeedHash: string;
  crashAt: number;
  phase: "betting" | "flying" | "crashed" | "cancelled";
  bettingEndsAt: string;
  startedAt: string | null;
  endedAt: string | null;
};

export type PendingAviatorBet = {
  id: string;
  userId: string;
  stake: number;
  autoCashout: number | null;
};

export type Store = {
  ensureUser(user: { id: string; phone: string | null; displayName: string | null }): Promise<void>;
  getProfile(userId: string): Promise<SessionUser | null>;
  getBalance(userId: string): Promise<number>;
  listTransactions(userId: string, limit?: number): Promise<WalletTx[]>;
  listBets(userId: string, limit?: number): Promise<BetRecord[]>;
  getStats(userId: string): Promise<{ wagered: number; won: number; bets: number }>;
  debit(
    userId: string,
    amount: number,
    type: WalletTxType,
    reference: string | null,
    metadata?: Record<string, unknown>,
  ): Promise<number>;
  credit(
    userId: string,
    amount: number,
    type: WalletTxType,
    reference: string | null,
    metadata?: Record<string, unknown>,
  ): Promise<number>;
  insertBet(bet: BetInput): Promise<void>;
  updateBet(
    id: string,
    patch: { payout?: number; multiplier?: number | null; status?: BetRecord["status"]; result?: Record<string, unknown> },
  ): Promise<void>;
  insertPayment(payment: PaymentRecord): Promise<void>;
  updatePayment(
    id: string,
    patch: Partial<Pick<PaymentRecord, "status" | "providerRef" | "metadata">>,
  ): Promise<void>;
  getPaymentByRef(providerRef: string): Promise<PaymentRecord | null>;
  getPaymentById(id: string): Promise<PaymentRecord | null>;
  /** Retraits encore "processing" créés avant une date (réconciliation). */
  listStaleWithdrawals(options: {
    before: string;
    userId?: string;
    limit?: number;
  }): Promise<PaymentRecord[]>;
  /** Crédite un dépôt une seule fois et le marque completed (atomique). */
  completeDeposit(paymentId: string): Promise<boolean>;
  /** Rembourse un retrait encore en cours et le marque failed (atomique). */
  failWithdrawal(paymentId: string, reason: string): Promise<boolean>;
  recordWebhook(eventId: string, type: string, payload: unknown): Promise<boolean>;
  getActiveAviatorRound(): Promise<AviatorRoundRecord | null>;
  getLatestAviatorRoundNumber(): Promise<number>;
  saveAviatorRound(round: AviatorRoundRecord): Promise<void>;
  listPendingAviatorBets(roundNumber?: number): Promise<PendingAviatorBet[]>;
  /** Rembourse une mise en attente une seule fois (atomique). */
  refundPendingBet(bet: PendingAviatorBet, reason: string): Promise<boolean>;
};
