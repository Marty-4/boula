import { jsonError, jsonOk, isSameOrigin, rateLimit, readJson } from "@/lib/http";
import { normalizePhone } from "@/lib/phone";
import { demoMode, supabaseConfigured } from "@/lib/env";
import { createServerSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Origine refusée", 403);
  const body = await readJson(request);
  const phone = normalizePhone(body.phone);
  if (!phone) return jsonError("Numéro invalide. Exemple : +242 06 000 00 00", 422);
  if (!rateLimit(`otp:${phone}`, 5, 60_000)) {
    return jsonError("Trop de demandes de code. Réessaie dans une minute.", 429);
  }

  if (supabaseConfigured) {
    const supabase = await createServerSupabase();
    // Canal SMS volontaire : Supabase appelle alors le Send SMS Hook, qui
    // envoie l'OTP par WhatsApp via la Cloud API de Meta. Le canal
    // "whatsapp" imposerait Twilio.
    const { error } = await supabase!.auth.signInWithOtp({ phone });
    if (error) {
      console.error("[auth] signInWithOtp", error.message);
      return jsonError(
        "Impossible d'envoyer le code WhatsApp. Vérifie le Send SMS Hook dans Supabase → Authentication → Hooks et les variables WHATSAPP_* du serveur.",
        502,
      );
    }
    return jsonOk({ channel: "whatsapp", phone });
  }

  if (!demoMode) return jsonError("Service d'authentification indisponible", 503);
  return jsonOk({
    channel: "demo",
    phone,
    hint: "Mode démo : utilise le code 123456",
  });
}
