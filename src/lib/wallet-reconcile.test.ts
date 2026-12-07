import { beforeAll, describe, expect, test } from "bun:test";
import type { PaymentRecord, Store } from "@/lib/db/types";

let reconcileWithdrawals: (opts: {
  userId?: string;
  limit?: number;
  store?: Store;
}) => Promise<{
  checked: number;
  completed: number;
  refunded: number;
  stillProcessing: number;
  skipped: number;
}>;

beforeAll(async () => {
  process.env.YABETOO_SECRET_KEY = "test-key";
  process.env.YABETOO_BASE_URL = "https://mock.yabetoo.test";
  const mod = await import("@/lib/wallet-reconcile");
  reconcileWithdrawals = mod.reconcileWithdrawals;
});

function createFakeStore(): Store {
  const balances = new Map<string, number>();
  const payments = new Map<string, PaymentRecord>();

  const store = {
    async ensureUser({ id }: { id: string }) {
      if (!balances.has(id)) balances.set(id, 0);
    },
    async insertPayment(payment: PaymentRecord) {
      payments.set(payment.id, { ...payment });
    },
    async debit(userId: string, amount: number) {
      balances.set(userId, (balances.get(userId) ?? 0) - amount);
      return balances.get(userId)!;
    },
    async getBalance(userId: string) {
      return balances.get(userId) ?? 0;
    },
    async getPaymentById(id: string) {
      return payments.get(id) ?? null;
    },
    async listStaleWithdrawals({
      before,
      userId,
      limit = 20,
    }: {
      before: string;
      userId?: string;
      limit?: number;
    }) {
      return [...payments.values()]
        .filter(
          (payment) =>
            payment.kind === "withdrawal" &&
            payment.status === "processing" &&
            payment.createdAt < before &&
            (!userId || payment.userId === userId),
        )
        .slice(0, limit);
    },
    async updatePayment(
      id: string,
      patch: Partial<Pick<PaymentRecord, "status" | "providerRef" | "metadata">>,
    ) {
      const payment = payments.get(id);
      if (payment) Object.assign(payment, patch);
    },
    async failWithdrawal(id: string) {
      const payment = payments.get(id);
      if (!payment || payment.status !== "processing") return false;
      payment.status = "failed";
      balances.set(payment.userId, (balances.get(payment.userId) ?? 0) + payment.amount);
      return true;
    },
  };

  return store as unknown as Store;
}

function mockFetch(map: Record<string, unknown>) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: unknown) => {
    const url = String(input);
    const match = url.match(/\/v1\/disbursement\/([^/?]+)/);
    const id = match ? decodeURIComponent(match[1]) : "";
    const body = map[id] ?? { data: { id, status: "processing" } };
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

describe("réconciliation des retraits", () => {
  test("clôture succeeded, rembourse failed et review rejected", async () => {
    const store = createFakeStore();
    const userId = "test-recon-user";
    await store.ensureUser({ id: userId, phone: "+242000000000", displayName: "Test" });

    const now = Date.now();
    const staleAt = new Date(now - 60 * 60 * 1000).toISOString(); // 1h ago (> 15 min)

    const rows = [
      { id: "pay-ok", amount: 1000, ref: "d-ok" },
      { id: "pay-fail", amount: 2000, ref: "d-fail" },
      { id: "pay-rej", amount: 3000, ref: "d-rej" },
      { id: "pay-pend", amount: 500, ref: "d-pend" },
    ];

    for (const row of rows) {
      await store.insertPayment({
        id: row.id,
        userId,
        kind: "withdrawal",
        amount: row.amount,
        status: "processing",
        providerRef: row.ref,
        phone: "+242000000000",
        operator: "mtn",
        createdAt: staleAt,
        metadata: {},
      });
      // Simule le débit déjà effectué lors de la demande de retrait.
      await store.debit(userId, row.amount, "withdrawal", row.id, { provider: "yabetoo" });
    }

    const balanceBefore = await store.getBalance(userId);

    const restore = mockFetch({
      "d-ok": { data: { id: "d-ok", status: "succeeded" } },
      "d-fail": { data: { id: "d-fail", status: "failed" } },
      "d-rej": { data: { id: "d-rej", status: "processing", review: { status: "rejected" } } },
      "d-pend": { data: { id: "d-pend", status: "processing", review: { status: "open" } } },
    });

    const summary = await reconcileWithdrawals({ userId, limit: 10, store });

    restore();

    expect(summary.checked).toBe(4);
    expect(summary.completed).toBe(1);
    expect(summary.refunded).toBe(2);
    expect(summary.stillProcessing).toBe(1);

    const ok = await store.getPaymentById("pay-ok");
    const fail = await store.getPaymentById("pay-fail");
    const rej = await store.getPaymentById("pay-rej");
    const pend = await store.getPaymentById("pay-pend");

    expect(ok?.status).toBe("completed");
    expect(fail?.status).toBe("failed");
    expect(rej?.status).toBe("failed");
    expect(pend?.status).toBe("processing");

    // Les deux retraits échoués/rejetés ont été remboursés (crédit).
    const balanceAfter = await store.getBalance(userId);
    expect(balanceAfter).toBe(balanceBefore + 2000 + 3000);
  });
});
