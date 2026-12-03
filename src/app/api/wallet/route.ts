import { jsonError, jsonOk } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { getStore } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return jsonError("Non authentifié", 401);
  const store = getStore();
  const [balance, transactions] = await Promise.all([
    store.getBalance(user.id),
    store.listTransactions(user.id, 30),
  ]);
  return jsonOk({ balance, transactions, demo: user.demo });
}
