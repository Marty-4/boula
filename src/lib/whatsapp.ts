import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "./env";

const TOLERANCE_SECONDS = 5 * 60;

/**
 * Vérifie la signature Standard Webhooks envoyée par Supabase Auth.
 * Le secret est au format `v1,whsec_<base64>` ; plusieurs secrets de
 * rotation peuvent être séparés par `|`.
 */
export function verifySupabaseHook(
  rawBody: string,
  headers: Headers,
  secret: string,
): boolean {
  const id = headers.get("webhook-id");
  const timestamp = headers.get("webhook-timestamp");
  const signatures = headers.get("webhook-signature");
  if (!id || !timestamp || !signatures || !secret) return false;
  if (!/^\d+$/.test(timestamp)) return false;

  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(timestamp)) > TOLERANCE_SECONDS) return false;

  for (const candidate of secret.split("|")) {
    const encoded = candidate.trim().replace(/^v1,/, "").replace(/^whsec_/, "");
    if (!encoded) continue;
    const key = Buffer.from(encoded, "base64");
    if (key.length === 0) continue;

    const expected = createHmac("sha256", key)
      .update(`${id}.${timestamp}.${rawBody}`)
      .digest();

    for (const part of signatures.split(" ")) {
      const [version, value] = part.split(",");
      if (version !== "v1" || !value) continue;
      const given = Buffer.from(value, "base64");
      if (given.length === expected.length && timingSafeEqual(given, expected)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Envoie un OTP par WhatsApp via la Cloud API de Meta.
 * Aucun Twilio : le message utilise un template d'authentification approuvé,
 * avec le code en paramètre du corps et du bouton « copier le code ».
 */
export async function sendWhatsAppOtp(phone: string, otp: string): Promise<void> {
  const token = env.whatsappToken;
  const phoneNumberId = env.whatsappPhoneNumberId;
  if (!token || !phoneNumberId) {
    throw new Error(
      "WhatsApp Cloud API non configurée (WHATSAPP_ACCESS_TOKEN / WHATSAPP_PHONE_NUMBER_ID)",
    );
  }

  const response = await fetch(
    `https://graph.facebook.com/${env.whatsappGraphVersion}/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: phone.replace(/^\+/, ""),
        type: "template",
        template: {
          name: env.whatsappOtpTemplate,
          language: { code: env.whatsappOtpTemplateLang },
          components: [
            {
              type: "body",
              parameters: [{ type: "text", text: otp }],
            },
            {
              type: "button",
              sub_type: "url",
              index: "0",
              parameters: [{ type: "text", text: otp }],
            },
          ],
        },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    },
  );

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    console.error("[auth] WhatsApp Cloud API", response.status, detail);
    throw new Error("Envoi WhatsApp impossible");
  }
}
