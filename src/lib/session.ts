import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { env, supabaseConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";
import { getStore } from "@/lib/db";
import type { SessionUser } from "@/lib/db/types";

export const SESSION_COOKIE = "boula_session";
const MAX_AGE = 60 * 60 * 24 * 30;

export function signDemoSession(userId: string): string {
  const signature = createHmac("sha256", env.demoSecret).update(userId).digest("hex");
  return `${Buffer.from(userId, "utf8").toString("base64url")}.${signature}`;
}

export function verifyDemoSession(raw: string | undefined): string | null {
  if (!raw) return null;
  const [encoded, signature] = raw.split(".");
  if (!encoded || !signature) return null;
  let userId: string;
  try {
    userId = Buffer.from(encoded, "base64url").toString("utf8");
  } catch {
    return null;
  }
  const expected = createHmac("sha256", env.demoSecret).update(userId).digest("hex");
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return userId;
}

/** Session courante : Supabase (téléphone vérifié) ou cookie démo signé. */
export async function getSessionUser(): Promise<SessionUser | null> {
  if (supabaseConfigured) {
    const supabase = await createServerSupabase();
    if (!supabase) return null;
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    const user = data.user;
    const firstName =
      (typeof user.user_metadata?.first_name === "string" ? user.user_metadata.first_name : null) ??
      (typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : null);
    return {
      id: user.id,
      phone: user.phone ?? null,
      displayName: firstName ?? null,
      firstName: firstName ?? null,
      demo: false,
    };
  }

  const jar = await cookies();
  const userId = verifyDemoSession(jar.get(SESSION_COOKIE)?.value);
  if (!userId) return null;
  const store = getStore();
  const profile = await store.getProfile(userId);
  if (!profile) return null;
  return profile;
}

/** Crée (si besoin) le profil applicatif et son wallet. */
export async function ensureUserRecord(user: {
  id: string;
  phone: string | null;
  displayName: string | null;
}) {
  if (supabaseConfigured) {
    const admin = createAdminClient();
    // ignoreDuplicates : ne remplace jamais un profil existant (nom, téléphone).
    await admin.from("profiles").upsert(
      { user_id: user.id, phone: user.phone, display_name: user.displayName },
      { onConflict: "user_id", ignoreDuplicates: true },
    );
    await admin.from("wallets").upsert({ user_id: user.id }, { onConflict: "user_id", ignoreDuplicates: true });
    return;
  }
  await getStore().ensureUser(user);
}

export async function setDemoSessionCookie(userId: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, signDemoSession(userId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearDemoSessionCookie() {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}
