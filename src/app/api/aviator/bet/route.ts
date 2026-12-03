import { jsonError, jsonOk, isSameOrigin, rateLimit, readJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { aviator } from "@/lib/aviator/engine";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Origine refusée", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("Connecte-toi pour jouer", 401);
  if (!rateLimit(`aviator:${user.id}`, 60, 60_000)) return jsonError("Ralentis un peu", 429);

  const body = await readJson(request);
  try {
    const result = await aviator().placeBet(user.id, body.stake, body.autoCashout);
    return jsonOk({ ...result, state: aviator().snapshot(user.id) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Mise refusée";
    return jsonError(message, message.includes("insufficient") ? 402 : 422);
  }
}
