import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env, supabaseConfigured } from "@/lib/env";

/**
 * Client Supabase lié aux cookies de la requête.
 * Utilisé uniquement pour l'auth (OTP téléphone) et la lecture de session.
 */
export async function createServerSupabase() {
  if (!supabaseConfigured) return null;
  const cookieStore = await cookies();

  return createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Appelé depuis un Server Component en lecture seule : ignoré,
          // le middleware / les route handlers rafraîchissent la session.
        }
      },
    },
  });
}
