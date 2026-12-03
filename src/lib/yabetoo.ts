import { env } from "./env";

export type YabetooIntent = {
  id: string;
  clientSecret: string;
  amount: number;
  currency: string;
  status?: string;
  metadata?: Record<string, unknown>;
};

export type YabetooChargeResult = {
  status: "succeeded" | "processing" | "failed" | "expired" | "unknown";
  amount?: number;
  intentId?: string;
  transactionId?: string;
  failureMessage?: string;
  raw: unknown;
};

export type YabetooDisbursement = {
  id: string;
  status: "processing" | "succeeded" | "failed" | "canceled";
  amount: number;
  review?: { status: string } | null;
  raw: unknown;
};

export type MomoOperator = "mtn" | "airtel";

export class YabetooError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status = 502, code?: string) {
    super(message);
    this.name = "YabetooError";
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init: RequestInit = {}, timeoutMs = 20_000): Promise<T> {
  if (!env.yabetooKey) throw new YabetooError("Yabetoo Pay n'est pas configuré", 503, "not_configured");

  const response = await fetch(`${env.yabetooBase}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.yabetooKey}`,
      ...(init.headers ?? {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });

  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = text;
  }

  if (!response.ok) {
    const body = payload as Record<string, unknown> | null;
    const message =
      (typeof body?.message === "string" && body.message) ||
      (typeof body?.error === "string" && body.error) ||
      `Erreur Yabetoo Pay (${response.status})`;
    throw new YabetooError(message, response.status, typeof body?.code === "string" ? body.code : undefined);
  }

  return payload as T;
}

/** Crée un payment intent (montant en unités entières, devise XAF). */
export async function createPaymentIntent(input: {
  amount: number;
  description?: string;
  metadata?: Record<string, unknown>;
}): Promise<YabetooIntent> {
  const data = await request<Record<string, unknown>>("/v1/payment-intents", {
    method: "POST",
    body: JSON.stringify({
      amount: Math.round(input.amount),
      currency: env.currency.toLowerCase(),
      description: input.description,
      metadata: input.metadata,
    }),
  });

  const intent = (data.data ?? data) as Record<string, unknown>;
  const id = String(intent.id ?? "");
  const clientSecret = String(intent.clientSecret ?? intent.client_secret ?? "");
  if (!id || !clientSecret) throw new YabetooError("Réponse Yabetoo Pay invalide (intent)", 502);

  return {
    id,
    clientSecret,
    amount: Number(intent.amount ?? input.amount),
    currency: String(intent.currency ?? env.currency).toUpperCase(),
    status: typeof intent.status === "string" ? intent.status : undefined,
    metadata: (intent.metadata as Record<string, unknown>) ?? input.metadata,
  };
}

/** Confirme l'intent avec un paiement Mobile Money (déclenche l'USSD). */
export async function confirmMobileMoney(input: {
  intent: YabetooIntent;
  amount: number;
  phone: string;
  operator: MomoOperator;
  firstName?: string;
  lastName?: string;
}): Promise<YabetooChargeResult> {
  const data = await request<Record<string, unknown>>(
    `/v1/payment-intents/${encodeURIComponent(input.intent.id)}/confirm`,
    {
      method: "POST",
      body: JSON.stringify({
        client_secret: input.intent.clientSecret,
        first_name: input.firstName ?? "Client",
        last_name: input.lastName ?? "Boula",
        payment_method_data: {
          type: "momo",
          momo: {
            country: env.yabetooCountry,
            msisdn: input.phone.replace(/^\+/, ""),
            operator_name: input.operator,
          },
        },
      }),
    },
  );

  const charge = (data.data ?? data) as Record<string, unknown>;
  const status = String(charge.status ?? "unknown");
  return {
    status: (["succeeded", "processing", "failed", "expired"].includes(status) ? status : "unknown") as YabetooChargeResult["status"],
    amount: Number(charge.amount ?? input.amount),
    intentId: typeof charge.intentId === "string" ? charge.intentId : input.intent.id,
    transactionId: typeof charge.transactionId === "string" ? charge.transactionId : undefined,
    failureMessage: typeof charge.failureMessage === "string" ? charge.failureMessage : undefined,
    raw: charge,
  };
}

/** Envoie un retrait vers un compte Mobile Money. */
export async function createDisbursement(input: {
  amount: number;
  phone: string;
  operator: MomoOperator;
  firstName: string;
  lastName: string;
  reference?: string;
}): Promise<YabetooDisbursement> {
  const data = await request<Record<string, unknown>>("/v1/disbursements", {
    method: "POST",
    body: JSON.stringify({
      amount: Math.round(input.amount),
      currency: env.currency,
      first_name: input.firstName,
      last_name: input.lastName,
      description: input.reference ? `Retrait ${input.reference}` : "Retrait Casino Boula",
      metadata: { reference: input.reference },
      payment_method_data: {
        type: "momo",
        momo: {
          msisdn: input.phone.replace(/^\+/, ""),
          country: env.yabetooCountry,
          operator_name: input.operator,
        },
      },
    }),
  });

  const row = (data.data ?? data) as Record<string, unknown>;
  const id = String(row.id ?? "");
  if (!id) throw new YabetooError("Réponse Yabetoo Pay invalide (disbursement)", 502);

  return {
    id,
    status: (["processing", "succeeded", "failed", "canceled"].includes(String(row.status))
      ? row.status
      : "processing") as YabetooDisbursement["status"],
    amount: Number(row.amount ?? input.amount),
    review: (row.review as { status: string } | null) ?? null,
    raw: row,
  };
}

export type YabetooDisbursementState = {
  id: string;
  status: "processing" | "succeeded" | "failed" | "canceled" | "unknown";
  reviewStatus: string | null;
};

/** Relit l'état d'un disbursement (réconciliation des retraits bloqués). */
export async function getDisbursement(id: string): Promise<YabetooDisbursementState> {
  const data = await request<Record<string, unknown>>(
    `/v1/disbursement/${encodeURIComponent(id)}`,
    { method: "GET" },
    10_000,
  );
  const row = (data.data ?? data) as Record<string, unknown>;
  const raw = String(row.status ?? "").toLowerCase();
  const status: YabetooDisbursementState["status"] =
    raw === "succeeded" || raw === "completed"
      ? "succeeded"
      : raw === "failed"
        ? "failed"
        : raw === "canceled" || raw === "cancelled"
          ? "canceled"
          : raw === "processing"
            ? "processing"
            : "unknown";
  const review = (row.review as { status?: string } | null) ?? null;

  return {
    id: String(row.id ?? id),
    status,
    reviewStatus: typeof review?.status === "string" ? review.status : null,
  };
}

/** Interprète un événement webhook Yabetoo et renvoie les infos utiles. */
export function parseWebhook(payload: unknown): {
  eventType: string;
  reference: string | null;
  status: "succeeded" | "failed" | "processing" | "cancelled" | "unknown";
  amount: number | null;
} {
  const body = (payload ?? {}) as Record<string, unknown>;
  const data = (body.data ?? body) as Record<string, unknown>;
  const eventType = String(body.type ?? body.event ?? data.type ?? "");
  const reference =
    (typeof data.intentId === "string" && data.intentId) ||
    (typeof data.id === "string" && data.id) ||
    null;

  const rawStatus = String(data.status ?? body.status ?? "").toLowerCase();
  const status: "succeeded" | "failed" | "processing" | "cancelled" | "unknown" =
    eventType.includes("succeeded") || rawStatus === "succeeded" || rawStatus === "completed"
      ? "succeeded"
      : eventType.includes("failed") || rawStatus === "failed" || rawStatus === "expired"
        ? "failed"
        : eventType.includes("canceled") || rawStatus === "canceled"
          ? "cancelled"
          : rawStatus === "processing"
            ? "processing"
            : "unknown";

  return {
    eventType,
    reference,
    status,
    amount: typeof data.amount === "number" ? data.amount : null,
  };
}
