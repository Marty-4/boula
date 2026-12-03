import { jsonError, jsonOk, isSameOrigin, readJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { aviator } from "@/lib/aviator/engine";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Origine refusée", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("Connecte-toi pour jouer", 401);

  await readJson(request);
  try {
    const result = await aviator().cashout(user.id);
    return jsonOk({ ...result, state: aviator().snapshot(user.id) });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Encaissement impossible", 422);
  }
}
