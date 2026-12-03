import { jsonError, jsonOk, isSameOrigin, readJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { doubleBlackjack, hitBlackjack, standBlackjack } from "@/lib/games/blackjack";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Origine refusée", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("Connecte-toi pour jouer", 401);

  const body = await readJson(request);
  const action = String(body.action ?? "");
  try {
    if (action === "hit") return jsonOk(await hitBlackjack(user.id, body.token));
    if (action === "stand") return jsonOk(await standBlackjack(user.id, body.token));
    if (action === "double") return jsonOk(await doubleBlackjack(user.id, body.token));
    return jsonError("Action inconnue", 422);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Action impossible";
    return jsonError(message, message.includes("insufficient") ? 402 : 422);
  }
}
