import { randomUUID } from "node:crypto";
import { jsonError, jsonOk, isSameOrigin, rateLimit, readJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { getStore } from "@/lib/db";
import { demoMode, env, yabetooConfigured } from "@/lib/env";
import { parsePaymentInput, providerError } from "@/lib/wallet";
import { confirmMobileMoney, createPaymentIntent } from "@/lib/yabetoo";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Origine refusée", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("Connecte-toi pour déposer", 401);
  if (!rateLimit(`deposit:${user.id}`, 6, 60_000)) {
    return jsonError("Trop de demandes de dépôt. Patiente une minute.", 429);
  }

  const parsed = parsePaymentInput(await readJson(request), user, "deposit");
  if (!parsed.ok) return jsonError(parsed.error, parsed.status);
  const { amount, phone, operator, firstName, lastName } = parsed.data;

  const store = getStore();
  const paymentId = randomUUID();

  // Mode démo : le paiement est simulé, jamais en production.
  if (!yabetooConfigured) {
    if (!demoMode) {
      return jsonError("Les paiements Mobile Money ne sont pas configurés sur ce serveur.", 503);
    }
    await store.insertPayment({
      id: paymentId,
      userId: user.id,
      kind: "deposit",
      amount,
      status: "processing",
      providerRef: `demo_${paymentId}`,
      phone,
      operator,
      createdAt: new Date().toISOString(),
      metadata: { demo: true },
    });
    // Même chemin atomique qu'en production : marquage + crédit indissociables.
    if (!(await store.completeDeposit(paymentId))) {
      return jsonError("Le dépôt n'a pas pu être crédité, réessaie.", 502);
    }
    return jsonOk({
      status: "completed",
      demo: true,
      balance: await store.getBalance(user.id),
      message: `Dépôt de ${amount} ${env.currency} crédité (mode démo).`,
    });
  }

  try {
    const intent = await createPaymentIntent({
      amount,
      description: `Dépôt Casino Boula — ${user.phone ?? user.id.slice(0, 8)}`,
      metadata: { paymentId, userId: user.id, kind: "deposit" },
    });

    await store.insertPayment({
      id: paymentId,
      userId: user.id,
      kind: "deposit",
      amount,
      status: "processing",
      providerRef: intent.id,
      phone,
      operator,
      createdAt: new Date().toISOString(),
      metadata: { intentId: intent.id },
    });

    const charge = await confirmMobileMoney({
      intent,
      amount,
      phone,
      operator,
      firstName,
      lastName,
    });

    if (charge.status === "succeeded") {
      // idempotent : le webhook ne pourra pas créditer une seconde fois
      await store.completeDeposit(paymentId);
      return jsonOk({
        status: "completed",
        balance: await store.getBalance(user.id),
        message: `Paiement confirmé, ${amount} ${env.currency} crédités.`,
      });
    }

    if (charge.status === "processing") {
      return jsonOk({
        status: "processing",
        message: "Valide le paiement Mobile Money sur ton téléphone. Le solde sera crédité dès confirmation.",
      });
    }

    await store.updatePayment(paymentId, { status: "failed" });
    return jsonError(
      charge.failureMessage ?? "Paiement refusé ou expiré. Vérifie ton solde Mobile Money et réessaie.",
      402,
    );
  } catch (error) {
    console.error("[wallet] deposit", error);
    const mapped = providerError(error);
    // Refus explicite : on clôture. Statut inconnu (timeout, 5xx) : on laisse
    // "processing", sinon un webhook de succès contredirait l'historique.
    if (mapped.definitive) {
      await store.updatePayment(paymentId, { status: "failed" }).catch(() => undefined);
    }
    return jsonError(mapped.message, mapped.status);
  }
}
