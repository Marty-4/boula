import { getStore } from "@/lib/db";
import type { PaymentRecord } from "@/lib/db/types";
import { yabetooConfigured } from "@/lib/env";
import { getDisbursement } from "@/lib/yabetoo";

/** Marge avant de considérer un retrait bloqué (Yabetoo est asynchrone, D+1 possible). */
const STALE_AFTER_MS = 15 * 60_000;
/** Sans référence prestataire, l'état réel est invérifiable : restitution après 24 h. */
const UNKNOWN_REFERENCE_GRACE_MS = 24 * 60 * 60_000;
/** Retraits traités par passage : borne l'attente d'une ouverture du wallet. */
export const RECONCILE_BATCH = 5;

export type ReconcileSummary = {
  checked: number;
  completed: number;
  refunded: number;
  stillProcessing: number;
  skipped: number;
};

type Outcome = "completed" | "refunded" | "processing" | "skipped";

/**
 * Relit chez Yabetoo les retraits restés en `processing` :
 * `succeeded` clôture, `failed` / `canceled` / vérification rejetée restitue,
 * un statut encore en cours est laissé pour un prochain passage.
 * Les retraits d'un même lot sont vérifiés en parallèle.
 */
export async function reconcileWithdrawals(
  options: { userId?: string; limit?: number } = {},
): Promise<ReconcileSummary> {
  // Sans intégration réelle, les retraits démo sont déjà réglés : rien à interroger.
  if (!yabetooConfigured) return summarize([]);

  const stale = await getStore().listStaleWithdrawals({
    before: new Date(Date.now() - STALE_AFTER_MS).toISOString(),
    userId: options.userId,
    limit: options.limit ?? RECONCILE_BATCH,
  });

  return summarize(await Promise.all(stale.map(resolveWithdrawal)));
}

function summarize(outcomes: Outcome[]): ReconcileSummary {
  const count = (outcome: Outcome) => outcomes.filter((item) => item === outcome).length;
  return {
    checked: outcomes.length,
    completed: count("completed"),
    refunded: count("refunded"),
    stillProcessing: count("processing"),
    skipped: count("skipped"),
  };
}

async function resolveWithdrawal(payment: PaymentRecord): Promise<Outcome> {
  const store = getStore();
  try {
    if (!payment.providerRef) {
      if (Date.now() - Date.parse(payment.createdAt) < UNKNOWN_REFERENCE_GRACE_MS) return "processing";
      console.warn(`[reconcile] retrait ${payment.id} sans référence prestataire : restitution`);
      return (await store.failWithdrawal(payment.id, "reconcile_unknown_reference"))
        ? "refunded"
        : "skipped";
    }

    const disbursement = await getDisbursement(payment.providerRef);

    if (disbursement.status === "succeeded") {
      await store.updatePayment(payment.id, {
        status: "completed",
        metadata: {
          ...(payment.metadata ?? {}),
          reconciledAt: new Date().toISOString(),
          providerStatus: "succeeded",
        },
      });
      return "completed";
    }

    const rejected = disbursement.reviewStatus === "rejected";
    if (disbursement.status === "failed" || disbursement.status === "canceled" || rejected) {
      const reason = rejected ? "provider_review_rejected" : `provider_${disbursement.status}`;
      return (await store.failWithdrawal(payment.id, reason)) ? "refunded" : "skipped";
    }

    return "processing";
  } catch (error) {
    // Statut inconnu : les fonds restent réservés, nouvel essai au prochain passage.
    console.error(`[reconcile] retrait ${payment.id} non vérifiable`, error);
    return "skipped";
  }
}
