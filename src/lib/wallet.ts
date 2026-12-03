import { env } from "./env";
import { parseAmount } from "./money";
import { normalizePhone, parseOperator, type MomoOperator } from "./phone";
import { YabetooError } from "./yabetoo";
import type { SessionUser } from "./db/types";

export const MAX_DEPOSIT = 2_000_000;
export const MAX_WITHDRAWAL = 1_000_000;

export type PaymentInput = {
  amount: number;
  phone: string;
  operator: MomoOperator;
  firstName: string;
  lastName: string;
};

export type InputResult<T> = { ok: true; data: T } | { ok: false; error: string; status: number };

type BaseInput =
  | { ok: true; data: { amount: number; phone: string; operator: MomoOperator } }
  | { ok: false; error: string; status: number };

function cleanName(value: unknown, fallback = ""): string {
  return String(value ?? "").trim().slice(0, 40) || fallback;
}

function baseInput(
  body: Record<string, unknown>,
  user: SessionUser,
  minimum: number,
  maximum: number,
): BaseInput {
  const amount = parseAmount(body.amount);
  if (!amount || amount < minimum) {
    return {
      ok: false,
      error: `Montant minimum : ${minimum.toLocaleString("fr-FR")} ${env.currency}`,
      status: 422,
    };
  }
  if (amount > maximum) {
    return {
      ok: false,
      error: `Montant maximum : ${maximum.toLocaleString("fr-FR")} ${env.currency}`,
      status: 422,
    };
  }

  const phone = normalizePhone(body.phone ?? user.phone);
  if (!phone) return { ok: false, error: "Numéro Mobile Money invalide", status: 422 };

  const operator = parseOperator(body.operator);
  if (!operator) return { ok: false, error: "Choisis un opérateur (MTN ou Airtel)", status: 422 };

  return { ok: true, data: { amount: Math.round(amount), phone, operator } };
}

export function parsePaymentInput(
  body: Record<string, unknown>,
  user: SessionUser,
  kind: "deposit" | "withdrawal",
): InputResult<PaymentInput> {
  const withdrawal = kind === "withdrawal";
  const base = baseInput(
    body,
    user,
    withdrawal ? env.minWithdrawal : env.minDeposit,
    withdrawal ? MAX_WITHDRAWAL : MAX_DEPOSIT,
  );
  if (!base.ok) return base;

  // Un dépôt peut se passer d'identité (nom par défaut) ; un retrait non.
  const firstName = cleanName(body.firstName, withdrawal ? "" : "Client");
  const lastName = cleanName(body.lastName, withdrawal ? "" : "Boula");
  if (!firstName || !lastName) {
    return { ok: false, error: "Prénom et nom requis pour le retrait Mobile Money", status: 422 };
  }

  return { ok: true, data: { ...base.data, firstName, lastName } };
}

/**
 * Traduit une erreur Yabetoo en message utilisateur.
 * `definitive` = le prestataire a explicitement refusé : on peut rembourser.
 */
export function providerError(error: unknown): { message: string; status: number; definitive: boolean } {
  if (error instanceof YabetooError) {
    if (error.status === 401 || error.status === 403) {
      return {
        message: "Paiement refusé par l'opérateur. Contacte le support si le problème persiste.",
        status: 402,
        definitive: true,
      };
    }
    if (error.status >= 400 && error.status < 500) {
      return { message: error.message, status: 402, definitive: true };
    }
    return {
      message: "L'opérateur de paiement est indisponible. Réessaie dans un instant.",
      status: 502,
      definitive: false,
    };
  }
  return {
    message: "Le service de paiement est momentanément indisponible.",
    status: 502,
    definitive: false,
  };
}
