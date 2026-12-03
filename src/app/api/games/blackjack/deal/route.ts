import { jsonError, jsonOk, isSameOrigin, readJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { startBlackjack } from "@/lib/games/blackjack";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Origine refusée", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("Connecte-toi pour jouer", 401);

  const body = await readJson(request);
  try {
    return jsonOk(await startBlackjack(user.id, body.stake, body.clientSeed));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Distribution impossible";
    return jsonError(message, message.includes("insufficient") ? 402 : 422);
  }
}
