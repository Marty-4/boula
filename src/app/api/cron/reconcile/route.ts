import { timingSafeEqual } from "node:crypto";
import { jsonError, jsonOk } from "@/lib/http";
import { env } from "@/lib/env";
import { reconcileWithdrawals } from "@/lib/wallet-reconcile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorized(request: Request): boolean {
  if (!env.cronSecret) return false;
  const provided =
    request.headers.get("x-cron-secret") ??
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    "";
  const a = Buffer.from(provided);
  const b = Buffer.from(env.cronSecret);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function run(request: Request) {
  if (!env.cronSecret) return jsonError("CRON_SECRET n'est pas configuré", 503);
  if (!authorized(request)) return jsonError("Non autorisé", 401);

  // Lot plus large que l'ouverture du wallet, vérifié en parallèle.
  const summary = await reconcileWithdrawals({ limit: 20 });
  return jsonOk({ summary });
}

export async function GET(request: Request) {
  return run(request);
}

export async function POST(request: Request) {
  return run(request);
}
