import { createHmac, timingSafeEqual } from "node:crypto";
import { getStore } from "@/lib/db";
import { env } from "@/lib/env";
import { parseWebhook } from "@/lib/yabetoo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SKEW_SECONDS = 600;

function extractSignature(header: string | null): string | null {
  if (!header) return null;
  // Formats acceptés : "v1=abc", "t=123,v1=abc", "abc"
  for (const part of header.split(",")) {
    const [key, value] = part.split("=");
    if (key?.trim() === "v1" && value) return value.trim();
  }
  return header.startsWith("v1=") ? header.slice(3).trim() : header.trim();
}

function verifySignature(
  rawBody: string,
  signature: string | null,
  timestamp: string | null,
  secret: string,
): boolean {
  if (!signature || !timestamp) return false;
  const issuedAt = Number(timestamp);
  if (!Number.isFinite(issuedAt)) return false;
  if (Math.abs(Date.now() / 1000 - issuedAt) > MAX_SKEW_SECONDS) return false;

  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  const a = Buffer.from(signature, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Récupère l'ID de paiement transmis dans les metadata Yabetoo. */
function metadataPaymentId(payload: unknown): string | null {
  const body = (payload ?? {}) as Record<string, unknown>;
  const data = (body.data ?? body) as Record<string, unknown>;
  const metadata = (data.metadata ?? body.metadata ?? {}) as Record<string, unknown>;
  const candidate = metadata.paymentId ?? metadata.reference;
  return typeof candidate === "string" && /^[0-9a-fA-F-]{36}$/.test(candidate) ? candidate : null;
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = extractSignature(request.headers.get("x-yabetoo-webhook-signature"));
  const timestamp = request.headers.get("x-yabetoo-webhook-timestamp");
  const eventHeader = request.headers.get("x-yabetoo-webhook-event") ?? "";
  const eventId =
    request.headers.get("x-yabetoo-webhook-id") ??
    `evt_${createHmac("sha256", env.demoSecret).update(rawBody).digest("hex").slice(0, 32)}`;

  if (!env.yabetooWebhookSecret) {
    console.error("[webhook] YABETOO_WEBHOOK_SECRET manquant : webhook refusé");
    return new Response("Webhook secret not configured", { status: 503 });
  }
  if (!verifySignature(rawBody, signature, timestamp, env.yabetooWebhookSecret)) {
    console.warn("[webhook] signature ou horodatage invalide");
    return new Response("Invalid signature", { status: 401 });
  }

  let payload: Record<string, unknown> = {};
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  const store = getStore();
  const { eventType, reference, status } = parseWebhook(payload);
  const type = eventType || eventHeader;

  const metadataId = metadataPaymentId(payload);
  const payment =
    (reference ? await store.getPaymentByRef(reference) : null) ??
    (metadataId ? await store.getPaymentById(metadataId) : null);

  if (!payment) {
    // Paiement inconnu : on répond 200 pour arrêter les tentatives.
    return new Response("ok (unknown payment)", { status: 200 });
  }

  try {
    if (payment.kind === "deposit") {
      if (status === "succeeded") {
        await store.completeDeposit(payment.id);
      } else if (status === "failed" && payment.status !== "completed") {
        await store.updatePayment(payment.id, { status: "failed" });
      }
    } else if (status === "succeeded") {
      await store.updatePayment(payment.id, { status: "completed" });
    } else if (status === "failed" || status === "cancelled") {
      await store.failWithdrawal(payment.id, `provider_${status}`);
    }
  } catch (error) {
    // On n'enregistre PAS l'événement : le prestataire pourra réessayer.
    console.error("[webhook] traitement échoué", error);
    return new Response("processing error", { status: 500 });
  }

  // Journalisé après traitement réussi ; les opérations étant idempotentes,
  // une livraison en double est sans effet même si cette écriture échoue.
  await store.recordWebhook(eventId, type, payload).catch((error) => {
    console.error("[webhook] journalisation impossible", error);
  });

  return new Response("ok", { status: 200 });
}
