import { jsonError, jsonOk, isSameOrigin, rateLimit, readJson } from "@/lib/http";
import { normalizePhone } from "@/lib/phone";
import { supabaseConfigured } from "@/lib/env";
import { createServerSupabase } from "@/lib/supabase/server";
import { ensureUserRecord, setDemoSessionCookie } from "@/lib/session";
import { getStore } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Origine refusée", 403);
  const body = await readJson(request);
  const phone = normalizePhone(body.phone);
  const token = String(body.token ?? "").replace(/\s/g, "");
  const firstName = String(body.firstName ?? "").trim().slice(0, 40) || null;

  if (!phone) return jsonError("Numéro invalide", 422);
  if (!/^\d{4,8}$/.test(token)) return jsonError("Code invalide", 422);
  if (!rateLimit(`verify:${phone}`, 8, 60_000)) {
    return jsonError("Trop de tentatives. Réessaie dans une minute.", 429);
  }

  if (supabaseConfigured) {
    const supabase = await createServerSupabase();
    // WhatsApp et SMS partagent le même type d'OTP côté Supabase.
    const { data, error } = await supabase!.auth.verifyOtp({ phone, token, type: "sms" });
    if (error || !data.user) {
      return jsonError("Code incorrect ou expiré", 401);
    }
    await ensureUserRecord({
      id: data.user.id,
      phone: data.user.phone ?? phone,
      displayName: firstName,
    });
    return jsonOk({ phone: data.user.phone ?? phone, demo: false });
  }

  if (token !== "123456") return jsonError("Code incorrect (mode démo : 123456)", 401);

  const userId = `demo:${phone}`;
  await getStore().ensureUser({ id: userId, phone, displayName: firstName ?? `Joueur ${phone.slice(-4)}` });
  await ensureUserRecord({ id: userId, phone, displayName: firstName ?? `Joueur ${phone.slice(-4)}` });
  await setDemoSessionCookie(userId);

  const store = getStore();
  return jsonOk({
    phone,
    demo: true,
    balance: await store.getBalance(userId),
  });
}
