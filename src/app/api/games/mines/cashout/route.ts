import { jsonError, jsonOk, isSameOrigin, readJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { cashoutMines } from "@/lib/games/mines";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Origine refusée", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("Connecte-toi pour jouer", 401);

  const body = await readJson(request);
  try {
    return jsonOk(await cashoutMines(user.id, body.token));
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Encaissement impossible", 422);
  }
}
