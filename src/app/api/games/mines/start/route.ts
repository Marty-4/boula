import { jsonError, jsonOk, isSameOrigin, readJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { startMines } from "@/lib/games/mines";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Origine refusée", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("Connecte-toi pour jouer", 401);

  const body = await readJson(request);
  try {
    const data = await startMines(user.id, body.stake, body.mines, body.clientSeed);
    return jsonOk(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Impossible de démarrer la partie";
    return jsonError(message, message.includes("Solde") || message.includes("insufficient") ? 402 : 422);
  }
}
