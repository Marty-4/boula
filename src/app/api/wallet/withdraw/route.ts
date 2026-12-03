import { randomUUID } from "node:crypto";
import { jsonError, jsonOk, isSameOrigin, rateLimit, readJson } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { getStore } from "@/lib/db";
import { demoMode, env, yabetooConfigured } from "@/lib/env";
import { parsePaymentInput, providerError } from "@/lib/wallet";
import { createDisbursement } from "@/lib/yabetoo";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Origine refusée", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("Connecte-toi pour retirer", 401);
  if (!rateLimit(`withdraw:${user.id}`, 4, 60_000)) {
    return jsonError("Trop de demandes de retrait. Patiente une minute.", 429);
  }

  const parsed = parsePaymentInput(await readJson(request), user, "withdrawal");
  if (!parsed.ok) return jsonError(parsed.error, parsed.status);
  const { amount, phone, operator, firstName, lastName } = parsed.data;

  const store = getStore();
  const paymentId = randomUUID();

  if (!yabetooConfigured && !demoMode) {
    return jsonError("Les retraits Mobile Money ne sont pas configurés sur ce serveur.", 503);
  }

  try {
    await store.debit(user.id, amount, "withdrawal", paymentId, { operator, phone });
  } catch {
    return jsonError("Solde insuffisant", 402);
  }

  // Le débit est enregistré avant tout appel réseau : jamais de retrait sans trace.
  try {
    await store.insertPayment({
      id: paymentId,
      userId: user.id,
      kind: "withdrawal",
      amount,
      status: "processing",
      providerRef: null,
      phone,
      operator,
      createdAt: new Date().toISOString(),
      metadata: demoMode && !yabetooConfigured ? { demo: true } : {},
    });
  } catch (error) {
    console.error("[wallet] withdraw record", error);
    // Aucune ligne de paiement : on restitue directement le débit.
    await store
      .credit(user.id, amount, "refund", paymentId, { reason: "payment_record_failed" })
      .catch((refundError) => console.error("[wallet] restitution impossible", refundError));
    return jsonError("Retrait impossible pour le moment, réessaie.", 502);
  }

  if (!yabetooConfigured) {
    // Mode démo uniquement (Supabase absent) : simulation complète.
    await store.updatePayment(paymentId, { status: "completed", providerRef: `demo_${paymentId}` });
    return jsonOk({
      status: "completed",
      demo: true,
      balance: await store.getBalance(user.id),
      message: `Retrait de ${amount} ${env.currency} simulé (mode démo).`,
    });
  }

  try {
    const disbursement = await createDisbursement({
      amount,
      phone,
      operator,
      firstName,
      lastName,
      reference: paymentId,
    });

    await store.updatePayment(paymentId, {
      providerRef: disbursement.id,
      status: "processing",
      metadata: { disbursementId: disbursement.id, review: disbursement.review?.status ?? null },
    });

    // Refus immédiat (réponse 200 mais statut failed) : sans ça les fonds
    // resteraient réservés indéfiniment en attendant un webhook qui ne viendra pas.
    if (disbursement.status === "failed" || disbursement.status === "canceled") {
      await store.failWithdrawal(paymentId, `provider_${disbursement.status}`).catch((error) => {
        console.error("[wallet] remboursement du retrait impossible", error);
      });
      return jsonError("Retrait refusé par l'opérateur. Les fonds ont été restitués sur ton solde.", 402);
    }

    return jsonOk({
      status: disbursement.status,
      balance: await store.getBalance(user.id),
      message:
        disbursement.review?.status === "open"
          ? "Retrait en cours de vérification. Les fonds sont réservés."
          : "Retrait envoyé. Tu recevras le Mobile Money après validation de l'opérateur.",
    });
  } catch (error) {
    console.error("[wallet] withdraw", error);
    const mapped = providerError(error);

    if (mapped.definitive) {
      // Refus explicite du prestataire : les fonds sont restitués immédiatement.
      await store.failWithdrawal(paymentId, "provider_rejected").catch((refundError) => {
        console.error("[wallet] remboursement du retrait impossible", refundError);
      });
      return jsonError(mapped.message, mapped.status);
    }

    // Statut inconnu (timeout, 5xx) : les fonds restent réservés, le webhook tranchera.
    return jsonError(
      "Statut du retrait incertain, les fonds restent réservés. Vérifie ton historique avant de réessayer.",
      502,
    );
  }
}
