import { jsonError, jsonOk, isSameOrigin, rateLimit, readJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import {
  assertStake,
  computeOutcome,
  isInstantGame,
  settleInstantBet,
} from "@/lib/games/engine";
import { hashSeed, newServerSeed, normalizeClientSeed } from "@/lib/fair";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ game: string }> },
) {
  if (!isSameOrigin(request)) return jsonError("Origine refusée", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("Connecte-toi pour jouer", 401);
  if (!rateLimit(`play:${user.id}`, 120, 60_000)) {
    return jsonError("Trop de mises en peu de temps. Ralentis un peu.", 429);
  }

  const { game } = await params;
  if (!isInstantGame(game)) return jsonError("Jeu introuvable", 404);

  const body = await readJson(request);
  let stake: number;
  try {
    stake = assertStake(body.stake);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Mise invalide", 422);
  }

  const serverSeed = newServerSeed();
  const clientSeed = normalizeClientSeed(body.clientSeed);
  const nonce = Math.floor(Math.random() * 1_000_000_000);

  const outcome = computeOutcome(
    game,
    { stake, nonce, serverSeed, serverSeedHash: hashSeed(serverSeed), clientSeed },
    stake,
    body,
  );

  try {
    const settled = await settleInstantBet({
      userId: user.id,
      game,
      stake,
      outcome,
      params: body,
    });
    return jsonOk({
      balance: settled.balance,
      betId: settled.betId,
      result: outcome.result,
      multiplier: outcome.multiplier,
      payout: outcome.payout,
      status: outcome.status,
      fair: {
        serverSeedHash: outcome.fair.serverSeedHash,
        serverSeed: outcome.fair.serverSeed,
        clientSeed,
        nonce,
      },
    });
  } catch (error) {
    const message = error instanceof Error && error.message.includes("insufficient") ? "Solde insuffisant" : "La mise n'a pas pu être enregistrée";
    return jsonError(message, 402);
  }
}
