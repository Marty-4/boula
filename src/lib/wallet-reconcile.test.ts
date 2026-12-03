import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, readFileSync, renameSync, writeFileSync } from "fs";
import { join } from "path";

const DATA_FILE = join(process.cwd(), ".data", "demo-state.json");
const BACKUP_FILE = join("/tmp", "casino-demo-state.backup.json");

let reconcileWithdrawals: (opts?: { userId?: string; limit?: number }) => Promise<any>;
let getStore: () => any;
let memoryStore: any;

beforeAll(async () => {
  process.env.YABETOO_SECRET_KEY = "test-key";
  process.env.YABETOO_BASE_URL = "https://mock.yabetoo.test";

  // Préserve l'état démo réel pendant le test.
  if (existsSync(DATA_FILE)) {
    writeFileSync(BACKUP_FILE, readFileSync(DATA_FILE));
    try {
      renameSync(DATA_FILE, `${DATA_FILE}.bak`);
    } catch {
      // ignore
    }
  }

  const reconcileMod = await import("@/lib/wallet-reconcile");
  reconcileWithdrawals = reconcileMod.reconcileWithdrawals;
  const dbMod = await import("@/lib/db");
  getStore = dbMod.getStore;
  const memMod = await import("@/lib/db/memory");
  memoryStore = memMod.memoryStore;
});

afterAll(() => {
  // Restaure l'état démo.
  try {
    if (existsSync(`${DATA_FILE}.bak`)) {
      renameSync(`${DATA_FILE}.bak`, DATA_FILE);
    }
  } catch {
    // ignore
  }
  if (existsSync(BACKUP_FILE)) {
    try {
      writeFileSync(DATA_FILE, readFileSync(BACKUP_FILE));
    } catch {
      // ignore
    }
  }
});

function mockFetch(map: Record<string, any>) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: any) => {
    const url = String(input);
    const match = url.match(/\/v1\/disbursement\/([^/?]+)/);
    const id = match ? decodeURIComponent(match[1]) : "";
    const body = map[id] ?? { data: { id, status: "processing" } };
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as any;
  return () => {
    globalThis.fetch = original;
  };
}

describe("réconciliation des retraits", () => {
  test("clôture succeeded, rembourse failed et review rejected", async () => {
    const userId = "test-recon-user";
    await memoryStore.ensureUser({ id: userId, phone: "+242000000000", displayName: "Test" });

    const now = Date.now();
    const staleAt = new Date(now - 60 * 60 * 1000).toISOString(); // 1h ago (> 15 min)

    const payments = [
      { id: "pay-ok", amount: 1000, ref: "d-ok", status: "processing" as const },
      { id: "pay-fail", amount: 2000, ref: "d-fail", status: "processing" as const },
      { id: "pay-rej", amount: 3000, ref: "d-rej", status: "processing" as const },
      { id: "pay-pend", amount: 500, ref: "d-pend", status: "processing" as const },
    ];

    for (const p of payments) {
      await memoryStore.insertPayment({
        id: p.id,
        userId,
        kind: "withdrawal",
        amount: p.amount,
        status: "processing",
        providerRef: p.ref,
        phone: "+242000000000",
        operator: "mtn",
        createdAt: staleAt,
        metadata: {},
      });
      // Simule le débit déjà effectué lors de la demande de retrait.
      await memoryStore.debit(userId, p.amount, "withdrawal", p.id, { provider: "yabetoo" });
    }

    const balanceBefore = await memoryStore.getBalance(userId);

    const restore = mockFetch({
      "d-ok": { data: { id: "d-ok", status: "succeeded" } },
      "d-fail": { data: { id: "d-fail", status: "failed" } },
      "d-rej": { data: { id: "d-rej", status: "processing", review: { status: "rejected" } } },
      "d-pend": { data: { id: "d-pend", status: "processing", review: { status: "open" } } },
    });

    const summary = await reconcileWithdrawals({ userId, limit: 10 });

    restore();

    expect(summary.checked).toBe(4);
    expect(summary.completed).toBe(1);
    expect(summary.refunded).toBe(2);
    expect(summary.stillProcessing).toBe(1);

    const ok = await memoryStore.getPaymentById("pay-ok");
    const fail = await memoryStore.getPaymentById("pay-fail");
    const rej = await memoryStore.getPaymentById("pay-rej");
    const pend = await memoryStore.getPaymentById("pay-pend");

    expect(ok.status).toBe("completed");
    expect(fail.status).toBe("failed");
    expect(rej.status).toBe("failed");
    expect(pend.status).toBe("processing");

    // Les deux retraits échoués/rejetés ont été remboursés (crédit).
    const balanceAfter = await memoryStore.getBalance(userId);
    expect(balanceAfter).toBe(balanceBefore + 2000 + 3000);
  });
});