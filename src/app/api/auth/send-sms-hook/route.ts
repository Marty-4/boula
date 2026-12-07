import { env } from "@/lib/env";
import { sendWhatsAppOtp, verifySupabaseHook } from "@/lib/whatsapp";

export const runtime = "nodejs";

type HookPayload = {
  user?: { phone?: string };
  sms?: { otp?: string };
};

function hookError(status: number, message: string) {
  return Response.json(
    { error: { http_code: status, message } },
    { status },
  );
}

/**
 * Send SMS Hook Supabase : reçoit l'OTP généré par Supabase et l'envoie par
 * WhatsApp via la Cloud API de Meta. La requête est authentifiée par la
 * signature Standard Webhooks, donc aucun Twilio n'est nécessaire.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();

  if (!env.sendSmsHookSecret) {
    console.error("[auth] SEND_SMS_HOOK_SECRET manquant");
    return hookError(503, "Send SMS Hook non configuré");
  }

  if (!verifySupabaseHook(rawBody, request.headers, env.sendSmsHookSecret)) {
    return hookError(401, "Signature invalide");
  }

  let payload: HookPayload;
  try {
    payload = JSON.parse(rawBody) as HookPayload;
  } catch {
    return hookError(400, "Payload invalide");
  }

  const phone = payload.user?.phone ?? "";
  const otp = String(payload.sms?.otp ?? "");
  if (!/^\+\d{6,15}$/.test(phone) || !/^\d{4,10}$/.test(otp)) {
    return hookError(422, "Téléphone ou code invalide");
  }

  try {
    await sendWhatsAppOtp(phone, otp);
  } catch (error) {
    console.error("[auth] send-sms-hook", error);
    return hookError(502, "Envoi WhatsApp impossible");
  }

  return Response.json({});
}
