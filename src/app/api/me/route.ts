import { jsonError, jsonOk } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { getStore } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return jsonError("Non authentifié", 401);

  const store = getStore();
  const [balance, transactions, stats] = await Promise.all([
    store.getBalance(user.id),
    store.listTransactions(user.id, 5),
    store.getStats(user.id),
  ]);

  return jsonOk({
    user: { id: user.id, phone: user.phone, displayName: user.displayName, demo: user.demo },
    balance,
    transactions,
    stats,
  });
}
